/**
 * Minimal, dependency-free Salesforce REST API client used for all headless calls.
 * - query() follows nextRecordsUrl until every row is fetched
 * - a 401 triggers one token refresh + retry via the supplied refresh() callback
 */

// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type SfRecord = Record<string, any>;

export interface Token {
    accessToken: string;
    instanceUrl: string;
}

export class SalesforceError extends Error {
    status: number;
    errorCode?: string;
    constructor(status: number, body: unknown) {
        const first = (Array.isArray(body) ? body[0] : body) as SfRecord | null;
        super(first?.message || first?.error_description || `Salesforce request failed (${status})`);
        this.name = 'SalesforceError';
        this.status = status;
        this.errorCode = first?.errorCode || first?.error;
    }
}

export class SalesforceClient {
    instanceUrl: string;
    accessToken: string;
    readonly apiVersion: string;
    private readonly refreshFn?: () => Promise<Token>;

    constructor(opts: { token: Token; apiVersion?: string; refresh?: () => Promise<Token> }) {
        this.instanceUrl = opts.token.instanceUrl.replace(/\/$/, '');
        this.accessToken = opts.token.accessToken;
        this.apiVersion = opts.apiVersion ?? '62.0';
        this.refreshFn = opts.refresh;
    }

    get base(): string {
        return `/services/data/v${this.apiVersion}`;
    }

    async request<T = SfRecord>(path: string, init: { method?: string; body?: unknown } = {}, retried = false): Promise<T> {
        const url = path.startsWith('http') ? path : `${this.instanceUrl}${path}`;
        const res = await fetch(url, {
            method: init.method ?? 'GET',
            headers: {
                Authorization: `Bearer ${this.accessToken}`,
                Accept: 'application/json',
                ...(init.body ? { 'Content-Type': 'application/json' } : {})
            },
            body: init.body ? JSON.stringify(init.body) : undefined
        });

        if (res.status === 401 && this.refreshFn && !retried) {
            const fresh = await this.refreshFn();
            this.accessToken = fresh.accessToken;
            this.instanceUrl = fresh.instanceUrl.replace(/\/$/, '');
            return this.request<T>(path, init, true);
        }
        if (res.status === 204) return null as T;
        const text = await res.text();
        const data = text ? JSON.parse(text) : null;
        if (!res.ok) throw new SalesforceError(res.status, data);
        return data as T;
    }

    /** Run SOQL and return every record (follows pagination). */
    async query(soql: string, maxRecords = 10000): Promise<SfRecord[]> {
        let res = await this.request(`${this.base}/query?q=${encodeURIComponent(compact(soql))}`);
        const records: SfRecord[] = [...res.records];
        while (!res.done && res.nextRecordsUrl && records.length < maxRecords) {
            res = await this.request(res.nextRecordsUrl);
            records.push(...res.records);
        }
        return records.map(stripAttributes);
    }

    /** SELECT COUNT() ... */
    async count(soql: string): Promise<number> {
        const res = await this.request(`${this.base}/query?q=${encodeURIComponent(compact(soql))}`);
        return res.totalSize;
    }

    async create(sobject: string, fields: SfRecord): Promise<string> {
        const res = await this.request(`${this.base}/sobjects/${sobject}`, { method: 'POST', body: fields });
        return res.id;
    }

    async update(sobject: string, id: string, fields: SfRecord): Promise<void> {
        await this.request(`${this.base}/sobjects/${sobject}/${soqlId(id)}`, { method: 'PATCH', body: fields });
    }

    private describes = new Map<string, Promise<Map<string, SfRecord>>>();

    /** Field metadata the current user can see on an object (cached per connection). */
    fieldsOf(sobject: string): Promise<Map<string, SfRecord>> {
        let p = this.describes.get(sobject);
        if (!p) {
            p = this.request(`${this.base}/sobjects/${sobject}/describe`).then(
                (d) => new Map((d.fields as SfRecord[]).map((f) => [f.name as string, f]))
            );
            p.catch(() => this.describes.delete(sobject));
            this.describes.set(sobject, p);
        }
        return p;
    }

    /**
     * Comma-separated list of the given fields the user can read on `sobject`. Relationship
     * paths (Owner.Name) are kept when their lookup field (OwnerId) is readable. Field-level
     * security differs per org, so queries use this instead of hard-coded field lists.
     */
    async readable(sobject: string, fields: string[]): Promise<string> {
        const meta = await this.fieldsOf(sobject);
        return fields
            .filter((f) => {
                if (!f.includes('.')) return meta.has(f);
                const rel = f.split('.')[0];
                return [...meta.values()].some((m) => m.relationshipName === rel);
            })
            .join(', ');
    }

    /** Drop fields the user cannot set on create (keeps `attributes`). */
    async createableOnly(sobject: string, rec: SfRecord): Promise<SfRecord> {
        const meta = await this.fieldsOf(sobject);
        return Object.fromEntries(Object.entries(rec).filter(([k]) => k === 'attributes' || meta.get(k)?.createable));
    }

    /** Insert many records (any mix of types, each with attributes.type) in chunks of 200. */
    async createMany(records: SfRecord[]): Promise<string[]> {
        const ids: string[] = [];
        for (let i = 0; i < records.length; i += 200) {
            const res = await this.request<SfRecord[]>(`${this.base}/composite/sobjects`, {
                method: 'POST',
                body: { allOrNone: true, records: records.slice(i, i + 200) }
            });
            const failed = res.find((r) => !r.success);
            if (failed) throw new Error(`Insert failed: ${JSON.stringify(failed.errors)}`);
            ids.push(...res.map((r) => r.id));
        }
        return ids;
    }

    async deleteMany(ids: string[]): Promise<void> {
        for (let i = 0; i < ids.length; i += 200) {
            await this.request(`${this.base}/composite/sobjects?ids=${ids.slice(i, i + 200).join(',')}&allOrNone=false`, {
                method: 'DELETE'
            });
        }
    }
}

function compact(soql: string): string {
    return soql.replace(/\s+/g, ' ').trim();
}

/** Drop the REST "attributes" envelope, recursively for parent relationships. */
function stripAttributes(rec: SfRecord): SfRecord {
    const out: SfRecord = {};
    for (const [k, v] of Object.entries(rec)) {
        if (k === 'attributes') continue;
        if (v && typeof v === 'object' && !Array.isArray(v) && 'attributes' in v) out[k] = stripAttributes(v);
        else if (v && typeof v === 'object' && Array.isArray(v.records)) out[k] = v.records.map(stripAttributes);
        else out[k] = v;
    }
    return out;
}

/** Guard for ids interpolated into SOQL. */
export function soqlId(id: string): string {
    if (!/^[a-zA-Z0-9]{15,18}$/.test(String(id))) throw new Error(`Invalid Salesforce id: ${id}`);
    return id;
}

/** Escape a string literal for SOQL. */
export function soqlString(value: string): string {
    return String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}
