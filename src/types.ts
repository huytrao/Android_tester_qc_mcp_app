import type { QaConfig } from './config.js';
import type { HugomemoApiClient } from './api.js';
import type { LiveStateBridge } from './bridge.js';
import type { QaControlClient } from './control.js';

export interface ToolContext {
  readonly config: QaConfig;
  readonly api: HugomemoApiClient;
  readonly bridge: LiveStateBridge;
  readonly control: QaControlClient;
}

export interface ToolResult {
  readonly content: ReadonlyArray<{ type: 'text'; text: string }>;
  readonly structuredContent?: Record<string, unknown>;
  readonly isError?: boolean;
}

export interface ToolDefinition {
  readonly name: string;
  readonly description: string;
  readonly inputSchema: Record<string, unknown>;
  readonly handler: (args: Record<string, unknown>) => Promise<ToolResult>;
}
