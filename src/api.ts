import type { QaConfig } from './config.js';
import { assertConfigured, QaError } from './errors.js';
import { SafeHttpClient, type FetchLike } from './http.js';
import {
  accountExportSchema,
  entitlementSchema,
  healthSchema,
  parseContract,
  progressSchema,
  queueSchema,
  todaySchema,
  usageSchema,
  type AccountExport,
  type Entitlement,
  type Health,
  type Progress,
  type Queue,
  type Today,
  type Usage,
} from './contracts.js';

export interface HugomemoApiClient {
  health(): Promise<Health>;
  today(): Promise<Today>;
  progress(): Promise<Progress>;
  entitlement(): Promise<Entitlement>;
  usage(): Promise<Usage>;
  accountExport(maxRows: number): Promise<AccountExport>;
  levelQueue(gameId: string): Promise<Queue>;
}

export class HugomemoApi implements HugomemoApiClient {
  private readonly publicHttp: SafeHttpClient;
  private readonly authenticatedHttp: SafeHttpClient;

  constructor(private readonly config: QaConfig, fetchFn?: FetchLike) {
    const shared = {
      timeoutMs: config.requestTimeoutMs,
      maxResponseBytes: config.maxResponseBytes,
      ...(fetchFn ? { fetchFn } : {}),
    };
    this.publicHttp = new SafeHttpClient(config.apiBaseUrl, shared);
    this.authenticatedHttp = new SafeHttpClient(config.apiBaseUrl, {
      ...shared,
      ...(config.apiAccessToken ? { bearerToken: config.apiAccessToken } : {}),
    });
  }

  async health(): Promise<Health> {
    return parseContract(healthSchema, await this.publicHttp.get('/api/health'));
  }

  async today(): Promise<Today> {
    this.requireAccessToken();
    return parseContract(todaySchema, await this.authenticatedHttp.get('/api/today'));
  }

  async progress(): Promise<Progress> {
    this.requireAccessToken();
    return parseContract(progressSchema, await this.authenticatedHttp.get('/api/progress'));
  }

  async entitlement(): Promise<Entitlement> {
    this.requireAccessToken();
    return parseContract(entitlementSchema, await this.authenticatedHttp.get('/api/entitlement'));
  }

  async usage(): Promise<Usage> {
    this.requireAccessToken();
    return parseContract(usageSchema, await this.authenticatedHttp.get('/api/usage'));
  }

  async accountExport(maxRows: number): Promise<AccountExport> {
    this.requireAccessToken();
    if (!Number.isInteger(maxRows) || maxRows < 1 || maxRows > 10_000) {
      throw new QaError('invalid_max_rows');
    }
    return parseContract(
      accountExportSchema,
      await this.authenticatedHttp.get(`/api/account/export?max_rows=${maxRows}`),
    );
  }

  async levelQueue(gameId: string): Promise<Queue> {
    this.requireAccessToken();
    if (!['link', 'mask', 'math', 'logic'].includes(gameId)) throw new QaError('invalid_game_id');
    return parseContract(queueSchema, await this.authenticatedHttp.get(`/api/games/${gameId}/level-queue`));
  }

  private requireAccessToken(): void {
    assertConfigured(this.config.apiAccessToken, 'api_access_token_missing');
  }
}
