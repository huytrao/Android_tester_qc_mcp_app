import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';

import { HugomemoApi } from './api.js';
import { LiveStateBridge } from './bridge.js';
import { loadConfig } from './config.js';
import { QaControlClient } from './control.js';
import { publicError } from './errors.js';
import { createMcpServer } from './server.js';
import { createToolContext } from './tools.js';

async function main(): Promise<void> {
  try {
    const config = loadConfig();
    const api = new HugomemoApi(config);
    const bridge = new LiveStateBridge(config);
    const control = new QaControlClient(config);
    const server = createMcpServer(createToolContext(config, api, bridge, control));
    console.error('hugomemo-qa MCP ready; Android UI remains owned by Android MCP');
    await server.connect(new StdioServerTransport());
  } catch (error) {
    const failure = publicError(error);
    console.error(`hugomemo-qa MCP failed to start: ${failure.code}`);
    process.exitCode = 1;
  }
}

void main();
