/**
 * End-to-end MCP check: launch the built server over stdio with the real MCP client,
 * list tools/prompts, and call a tool. Uses a non-existent org alias, so no org is touched.
 * Run `npm run build` first.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

test('MCP server exposes command-center tools and prompts', async () => {
    const transport = new StdioClientTransport({
        command: process.execPath,
        args: [path.join(root, 'dist/index.js')],
        env: { ...process.env, SF_AUTH_MODE: 'cli', SF_ORG_ALIAS: '__claudeforce_test_no_such_org__' } as Record<string, string>,
        stderr: 'ignore'
    });
    const client = new Client({ name: 'claudeforce-test', version: '0.0.0' });
    await client.connect(transport);
    try {
        const { tools } = await client.listTools();
        const names = tools.map((t) => t.name).sort();
        assert.deepEqual(names, [
            'create_follow_up_task', 'get_account_360', 'get_agenda', 'get_command_center', 'get_flags',
            'get_likely_to_close', 'get_top_accounts', 'log_activity', 'soql_query', 'update_opportunity', 'whoami'
        ]);
        assert.equal(tools.find((t) => t.name === 'get_command_center')?.annotations?.readOnlyHint, true);
        assert.equal(tools.find((t) => t.name === 'update_opportunity')?.annotations?.destructiveHint, true);

        const { prompts } = await client.listPrompts();
        assert.deepEqual(prompts.map((p) => p.name).sort(), ['daily_briefing', 'fix_red_flags', 'meeting_prep', 'pipeline_review']);

        // No org behind this alias: the tool must fail gracefully with a helpful message.
        const res = await client.callTool({ name: 'whoami', arguments: {} });
        assert.equal(res.isError, true);
        const text = (res.content as { text: string }[])[0].text;
        assert.match(text, /sf org login web --alias __claudeforce_test_no_such_org__/);

        // Input validation happens before any Salesforce call.
        const bad = await client.callTool({ name: 'soql_query', arguments: { soql: 'DELETE FROM Account' } });
        assert.equal(bad.isError, true);
    } finally {
        await client.close();
    }
});
