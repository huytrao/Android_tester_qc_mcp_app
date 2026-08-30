import { readFile } from 'node:fs/promises';

import type { QaConfig } from './config.js';
import { QaError } from './errors.js';
import { SafeHttpClient, type FetchLike } from './http.js';
import { liveGameStateSchema, parseContract, type LiveGameState } from './contracts.js';

/** Optional app-side state channel. It is never required for API truth tools. */
export class LiveStateBridge {
  private readonly http?: SafeHttpClient;

  constructor(private readonly config: QaConfig, fetchFn?: FetchLike) {
    if (config.bridgeUrl) {
      this.http = new SafeHttpClient(config.bridgeUrl, {
        timeoutMs: config.requestTimeoutMs,
        maxResponseBytes: config.maxResponseBytes,
        ...(config.bridgeToken ? { bearerToken: config.bridgeToken } : {}),
        ...(fetchFn ? { fetchFn } : {}),
      });
    }
  }

  async read(): Promise<LiveGameState> {
    if (this.config.stateFile) {
      let raw: string;
      try {
        raw = await readFile(this.config.stateFile, 'utf8');
      } catch {
        throw new QaError('live_state_unavailable', { retryable: true });
      }
      try {
        return this.validateFresh(parseContract(liveGameStateSchema, JSON.parse(raw), 'live_state_invalid'));
      } catch (error) {
        if (error instanceof QaError) throw error;
        throw new QaError('live_state_invalid');
      }
    }
    if (this.http) {
      return this.validateFresh(parseContract(liveGameStateSchema, await this.http.get('/state'), 'live_state_invalid'));
    }
    throw new QaError('live_state_not_configured');
  }

  private validateFresh(state: LiveGameState): LiveGameState {
    const updatedAt = Date.parse(state.updated_at);
    const ageMs = Date.now() - updatedAt;
    if (!Number.isFinite(updatedAt) || ageMs > this.config.stateMaxAgeMs || ageMs < -60_000) {
      throw new QaError('live_state_stale', { retryable: true });
    }
    return state;
  }
}
