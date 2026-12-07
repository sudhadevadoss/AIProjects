# Claudeforce – Sales Rep Command Center for Claude

An MCP server that gives Claude a live, headless view of a rep's Salesforce day: KPIs, top-10 accounts,
deals likely to close (explainable score), today's agenda and next 7 days, and red/green flags –
plus safe write tools (log activity, create follow-up, update opportunity).

## Setup

```bash
npm install && npm run build
sf org login web --alias claudeforce          # sandbox: add --instance-url https://test.salesforce.com
npm run seed                                  # optional: fictional demo data (Developer/trial/sandbox orgs only)
```

The seed creates fictional Accounts, Contacts, Opportunities, Tasks, Events, Cases and Leads owned by you, adapting to the org's
field security and picklist values. `npm run seed -- --reset` replaces the demo data, `--reset-only` removes it.
Seeded opportunities are created "today", so they all show as *New Opportunity* green flags.

## Web UI

```bash
npm run ui        # http://localhost:3000 (PORT to change; binds to 127.0.0.1)
```

The same command center Claude sees: KPIs, today's agenda, likely-to-close deals with score reasons, red/green flags,
top 10 accounts, pipeline by stage, next 7 days, open cases and leads – every record links to Salesforce.
Type a rep's name in the header to view their dashboard (manager view).

## Connect Claude

**Claude Code** – this repo ships `.mcp.json`; open Claude Code in the folder and approve the `claudeforce` server (`/mcp` to check).

**Claude Desktop** – add to `claude_desktop_config.json`:

```json
{ "mcpServers": { "claudeforce": {
    "command": "node",
    "args": ["/absolute/path/to/claudeforce/dist/index.js"],
    "env": { "SF_AUTH_MODE": "cli", "SF_ORG_ALIAS": "claudeforce" } } } }
```

Then try the prompts: `daily_briefing`, `meeting_prep`, `pipeline_review`, `fix_red_flags`.

## Auth modes

| `SF_AUTH_MODE` | How | Use for |
|---|---|---|
| `cli` (default) | Reuses the Salesforce CLI login for `SF_ORG_ALIAS` | Local use |
| `client_credentials` | External Client App + `SF_LOGIN_URL`, `SF_CLIENT_ID`, `SF_CLIENT_SECRET` | Servers, no browser |

## Tools

Read: `whoami`, `get_command_center`, `get_top_accounts`, `get_likely_to_close`, `get_agenda`, `get_flags`, `get_account_360`, `soql_query` (SELECT only).
Write (Claude confirms first): `log_activity`, `create_follow_up_task`, `update_opportunity`.

Business rules live in `src/dashboard/compute.ts` (`RULES`) and are unit-tested: `npm test`.
