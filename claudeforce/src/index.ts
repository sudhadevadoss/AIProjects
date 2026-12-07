#!/usr/bin/env node
/**
 * Claudeforce MCP server – Sales Rep Command Center for Claude.
 * Runs over stdio: Claude Desktop / Claude Code launch it and call its tools.
 * NOTE: stdout carries the MCP protocol – log to stderr only.
 */
import { config } from 'dotenv';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { registerTools } from './tools/register.js';
import { registerPrompts } from './prompts.js';
import { authMode } from './salesforce/auth.js';

// Load .env from the project root regardless of the working directory Claude starts us in.
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
config({ path: path.join(root, '.env'), quiet: true });

const server = new McpServer(
    { name: 'claudeforce', version: '0.2.0' },
    {
        instructions:
            "Claudeforce is a sales rep command center on live Salesforce data. Start with get_command_center for briefings and 'what should I focus on' " +
            'questions; use get_account_360 for meeting prep; soql_query for anything else (read-only). ' +
            'log_activity, create_follow_up_task and update_opportunity write to Salesforce: confirm with the user first. ' +
            'Ground answers in tool results and never invent records.'
    }
);

registerTools(server);
registerPrompts(server);

await server.connect(new StdioServerTransport());
console.error(`[claudeforce] MCP server ready (Salesforce auth: ${authMode()})`);
