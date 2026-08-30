import type { QaConfig } from './config.js';
import { QaError } from './errors.js';
import { SafeHttpClient, type FetchLike } from './http.js';

export type ControlOperation =
  | 'reset-test-user'
  | 'set-subscription'
  | 'seed-questions'
  | 'set-game-level'
  | 'force-offline-queue';

/**
 * A deliberately narrow adapter for a local fixture service. The product API does not expose
 * destructive fixture controls, so the MCP never invents them or writes directly to production.
 */
export class QaControlClient {
  private readonly http?: SafeHttpClient;

  constructor(private readonly config: QaConfig, fetchFn?: FetchLike) {
    if (config.controlUrl && config.controlToken) {
      this.http = new SafeHttpClient(config.controlUrl, {
        timeoutMs: config.requestTimeoutMs,
        maxResponseBytes: config.maxResponseBytes,
        defaultHeaders: { 'X-Hugomemo-QA-Token': config.controlToken },
        ...(fetchFn ? { fetchFn } : {}),
      });
    }
  }

  async call(operation: ControlOperation, body: Record<string, unknown>): Promise<unknown> {
    if (!this.config.controlUrl) throw new QaError('control_plane_not_configured');
    if (!this.config.controlToken) throw new QaError('control_token_missing');
    if (!this.config.allowMutations) throw new QaError('mutations_not_enabled');
    if (this.config.environment === 'production') throw new QaError('production_mutations_forbidden');
    if (!this.http) throw new QaError('control_plane_not_configured');
    return this.http.post(`/v1/${operation}`, body);
  }
}
