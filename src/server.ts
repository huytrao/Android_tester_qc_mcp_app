import {
  CallToolRequestSchema,
  ErrorCode,
  ListToolsRequestSchema,
  McpError,
  type CallToolResult,
} from '@modelcontextprotocol/sdk/types.js';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';

import type { ToolContext, ToolDefinition } from './types.js';
import { createToolDefinitions } from './tools.js';

export function createMcpServer(context: ToolContext): Server {
  const definitions = createToolDefinitions(context);
  const byName = new Map(definitions.map((definition) => [definition.name, definition]));
  const server = new Server(
    { name: 'hugomemo-qa', version: '0.1.0' },
    { capabilities: { tools: {} } },
  );

  server.setRequestHandler(ListToolsRequestSchema, async () => ({
    tools: definitions.map(toMcpDefinition),
  }));

  server.setRequestHandler(CallToolRequestSchema, async (request): Promise<CallToolResult> => {
    const name = request.params.name;
    const definition = byName.get(name);
    if (!definition) {
      throw new McpError(ErrorCode.MethodNotFound, `Unknown QA tool: ${name}`);
    }
    const args = request.params.arguments ?? {};
    return definition.handler(args as Record<string, unknown>) as Promise<CallToolResult>;
  });

  return server;
}

function toMcpDefinition(definition: ToolDefinition): {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
} {
  return {
    name: definition.name,
    description: definition.description,
    inputSchema: definition.inputSchema,
  };
}
