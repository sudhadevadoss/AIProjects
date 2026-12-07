/**
 * Headless Salesforce authentication for the MCP server.
 *
 *  SF_AUTH_MODE=cli                 Reuse the Salesforce CLI login for SF_ORG_ALIAS
 *                                   (`sf org login web --alias claudeforce`). Best for local use.
 *  SF_AUTH_MODE=client_credentials  OAuth 2.0 Client Credentials flow against an External Client App
 *                                   (runs as the app's "run as" user). No browser – best for servers.
 */
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { SalesforceClient, soqlId, soqlString, type SfRecord, type Token } from './client.js';

const run = promisify(execFile);

export interface Rep {
    id: string;
    name: string;
    firstName: string;
    username: string;
    email?: string;
    timeZone?: string;
}

export interface Connection {
    sf: SalesforceClient;
    me: Rep; // the authenticated Salesforce user
}

const cfg = () => ({
    mode: (process.env.SF_AUTH_MODE || 'cli').toLowerCase(),
    alias: process.env.SF_ORG_ALIAS || 'claudeforce',
    apiVersion: process.env.SF_API_VERSION || '62.0',
    loginUrl: (process.env.SF_LOGIN_URL || '').replace(/\/$/, ''),
    clientId: process.env.SF_CLIENT_ID || '',
    clientSecret: process.env.SF_CLIENT_SECRET || ''
});

export const authMode = () => cfg().mode;

// ------------------------------------------------------------------ cli

async function cliToken(): Promise<Token & { username: string }> {
    const { alias } = cfg();
    let stdout: string;
    try {
        ({ stdout } = await run('sf', ['org', 'display', '--target-org', alias, '--json'], { maxBuffer: 10 * 1024 * 1024 }));
    } catch (e) {
        const err = e as { stdout?: string; message: string };
        let detail = err.message;
        try {
            detail = JSON.parse(err.stdout ?? '').message ?? detail;
        } catch {
            /* keep original */
        }
        throw new Error(`Salesforce CLI org "${alias}" is not available (${detail}). Run: sf org login web --alias ${alias}`);
    }
    const { result } = JSON.parse(stdout);
    if (!result?.accessToken) throw new Error(`No access token for "${alias}". Run: sf org login web --alias ${alias}`);
    return { accessToken: result.accessToken, instanceUrl: result.instanceUrl, username: result.username };
}

// --------------------------------------------------- client credentials

async function clientCredentialsToken(): Promise<Token & { userId?: string }> {
    const { loginUrl, clientId, clientSecret } = cfg();
    if (!loginUrl || !clientId || !clientSecret) {
        throw new Error('client_credentials mode needs SF_LOGIN_URL (your My Domain URL), SF_CLIENT_ID and SF_CLIENT_SECRET.');
    }
    const res = await fetch(`${loginUrl}/services/oauth2/token`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ grant_type: 'client_credentials', client_id: clientId, client_secret: clientSecret })
    });
    const data = (await res.json()) as SfRecord;
    if (!res.ok) throw new Error(`Salesforce token error: ${data.error_description || data.error}`);
    // data.id looks like https://<domain>/id/<orgId>/<userId>
    return { accessToken: data.access_token, instanceUrl: data.instance_url, userId: data.id?.split('/').pop() };
}

// --------------------------------------------------------------- common

const USER_FIELDS = 'Id, Name, FirstName, Username, Email, TimeZoneSidKey';

export function toRep(u: SfRecord): Rep {
    return {
        id: u.Id,
        name: u.Name,
        firstName: u.FirstName || u.Name,
        username: u.Username,
        email: u.Email,
        timeZone: u.TimeZoneSidKey
    };
}

let cached: Promise<Connection> | null = null;

/** One shared, lazily created connection; tokens refresh automatically on 401. */
export function getConnection(): Promise<Connection> {
    if (!cached) {
        cached = connect().catch((e) => {
            cached = null; // allow retry on the next tool call (e.g. after `sf org login web`)
            throw e;
        });
    }
    return cached;
}

async function connect(): Promise<Connection> {
    const { mode, apiVersion } = cfg();
    if (mode === 'cli') {
        const tok = await cliToken();
        const sf = new SalesforceClient({ token: tok, apiVersion, refresh: cliToken });
        const [u] = await sf.query(`SELECT ${USER_FIELDS} FROM User WHERE Username = '${soqlString(tok.username)}'`);
        return { sf, me: toRep(u) };
    }
    if (mode === 'client_credentials') {
        const tok = await clientCredentialsToken();
        const sf = new SalesforceClient({ token: tok, apiVersion, refresh: clientCredentialsToken });
        let u: SfRecord | undefined;
        if (tok.userId) [u] = await sf.query(`SELECT ${USER_FIELDS} FROM User WHERE Id = '${soqlId(tok.userId)}'`);
        if (!u) throw new Error('Could not determine the run-as user for the client credentials token.');
        return { sf, me: toRep(u) };
    }
    throw new Error(`Unknown SF_AUTH_MODE "${mode}" – use "cli" or "client_credentials".`);
}

/**
 * Resolve which rep a tool call is about. Default = the authenticated user.
 * Accepts a User Id, a username/email, or a (partial) full name – handy for managers.
 */
export async function resolveRep(conn: Connection, rep?: string): Promise<Rep> {
    const q = rep?.trim();
    if (!q || q.toLowerCase() === 'me') return conn.me;
    let where: string;
    if (/^005[a-zA-Z0-9]{12}([a-zA-Z0-9]{3})?$/.test(q)) where = `Id = '${soqlId(q)}'`;
    else if (q.includes('@')) where = `(Username = '${soqlString(q)}' OR Email = '${soqlString(q)}')`;
    else where = `Name LIKE '%${soqlString(q).replace(/[%_]/g, '\\$&')}%'`;
    const users = await conn.sf.query(`SELECT ${USER_FIELDS} FROM User WHERE IsActive = true AND ${where} LIMIT 6`);
    if (users.length === 0) throw new Error(`No active Salesforce user matches "${q}".`);
    if (users.length > 1) {
        throw new Error(`"${q}" matches several users: ${users.map((u) => `${u.Name} (${u.Username})`).join(', ')}. Be more specific.`);
    }
    return toRep(users[0]);
}
