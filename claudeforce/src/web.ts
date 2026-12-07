#!/usr/bin/env node
/**
 * Claudeforce web UI – the same command center Claude sees, as a local dashboard.
 *   npm run ui   ->  http://localhost:3000
 * Uses the same Salesforce auth (SF_AUTH_MODE / SF_ORG_ALIAS) as the MCP server.
 * Binds to 127.0.0.1 only: it acts with your Salesforce session.
 */
import { config } from 'dotenv';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getConnection, resolveRep } from './salesforce/auth.js';
import { buildDashboard } from './dashboard/build.js';
import { PAGE } from './web/page.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
config({ path: path.join(root, '.env'), quiet: true });

const port = Number(process.env.PORT || 3000);
const host = process.env.HOST || '127.0.0.1';

const send = (res: http.ServerResponse, status: number, type: string, body: string) => {
    res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' });
    res.end(body);
};

const server = http.createServer(async (req, res) => {
    const url = new URL(req.url ?? '/', `http://${req.headers.host ?? 'localhost'}`);
    try {
        if (req.method !== 'GET') return send(res, 405, 'text/plain', 'Method not allowed');
        if (url.pathname === '/') return send(res, 200, 'text/html; charset=utf-8', PAGE);
        if (url.pathname === '/api/dashboard') {
            const conn = await getConnection();
            const rep = await resolveRep(conn, url.searchParams.get('rep') ?? undefined);
            const data = await buildDashboard(conn.sf, rep);
            return send(res, 200, 'application/json', JSON.stringify({ ...data, instanceUrl: conn.sf.instanceUrl, signedInAs: conn.me.name }));
        }
        send(res, 404, 'text/plain', 'Not found');
    } catch (e) {
        send(res, 502, 'application/json', JSON.stringify({ error: e instanceof Error ? e.message : String(e) }));
    }
});

server.listen(port, host, () => console.log(`[claudeforce] Command center UI: http://localhost:${port}`));
