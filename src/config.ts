import { resolve } from 'node:path';

export type QaEnvironment = 'development' | 'test' | 'staging' | 'production';

export interface QaConfig {
  readonly apiBaseUrl: URL;
  readonly apiAccessToken?: string;
  readonly environment: QaEnvironment;
  readonly requestTimeoutMs: number;
  readonly maxResponseBytes: number;
  readonly stateMaxAgeMs: number;
  readonly bridgeUrl?: URL;
  readonly bridgeToken?: string;
  readonly stateFile?: string;
  readonly controlUrl?: URL;
  readonly controlToken?: string;
  readonly allowMutations: boolean;
  readonly allowRemoteControl: boolean;
  readonly artifactRoot: string;
}

export class ConfigError extends Error {
  constructor(public readonly code: string) {
    super(code);
    this.name = 'ConfigError';
  }
}

const LOOPBACK_HOSTS = new Set(['127.0.0.1', 'localhost', '::1', '[::1]']);

function stringValue(env: NodeJS.ProcessEnv, name: string): string | undefined {
  const value = env[name]?.trim();
  return value ? value : undefined;
}

function environmentValue(env: NodeJS.ProcessEnv): QaEnvironment {
  const value = stringValue(env, 'HUGOMEMO_QA_ENV') ?? 'development';
  if (!['development', 'test', 'staging', 'production'].includes(value)) {
    throw new ConfigError('invalid_environment');
  }
  return value as QaEnvironment;
}

function boundedInteger(
  env: NodeJS.ProcessEnv,
  name: string,
  fallback: number,
  minimum: number,
  maximum: number,
): number {
  const raw = stringValue(env, name);
  if (raw === undefined) return fallback;
  const value = Number(raw);
  if (!Number.isSafeInteger(value) || value < minimum || value > maximum) {
    throw new ConfigError(`invalid_${name.toLowerCase()}`);
  }
  return value;
}

function endpointUrl(value: string, invalidCode: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(value);
  } catch {
    throw new ConfigError(invalidCode);
  }
  if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) {
    throw new ConfigError(invalidCode);
  }
  if (parsed.search || parsed.hash || (parsed.pathname !== '' && parsed.pathname !== '/')) {
    throw new ConfigError(invalidCode);
  }
  parsed.pathname = '/';
  return parsed;
}

function optionalEndpoint(env: NodeJS.ProcessEnv, name: string, invalidCode: string): URL | undefined {
  const value = stringValue(env, name);
  return value ? endpointUrl(value, invalidCode) : undefined;
}

function isLoopback(url: URL): boolean {
  return LOOPBACK_HOSTS.has(url.hostname.toLowerCase());
}

/** Load configuration without logging any secret or private endpoint value. */
export function loadConfig(env: NodeJS.ProcessEnv = process.env): QaConfig {
  const environment = environmentValue(env);
  const apiBaseUrl = endpointUrl(
    stringValue(env, 'HUGOMEMO_API_URL') ?? stringValue(env, 'EXPO_PUBLIC_API_URL') ?? 'http://127.0.0.1:3000',
    'invalid_api_url',
  );
  const bridgeUrl = optionalEndpoint(env, 'HUGOMEMO_QA_BRIDGE_URL', 'invalid_bridge_url');
  const controlUrl = optionalEndpoint(env, 'HUGOMEMO_QA_CONTROL_URL', 'invalid_control_url');
  const allowMutations = env.HUGOMEMO_QA_ALLOW_MUTATIONS === '1';
  const allowRemoteControl = env.HUGOMEMO_QA_ALLOW_REMOTE_CONTROL === '1';

  if (controlUrl && !isLoopback(controlUrl) && !allowRemoteControl) {
    throw new ConfigError('remote_control_requires_explicit_opt_in');
  }
  if (environment === 'production' && allowMutations) {
    throw new ConfigError('production_mutations_forbidden');
  }

  const stateFile = stringValue(env, 'HUGOMEMO_QA_STATE_FILE');
  return {
    apiBaseUrl,
    ...(stringValue(env, 'HUGOMEMO_QA_ACCESS_TOKEN')
      ? { apiAccessToken: stringValue(env, 'HUGOMEMO_QA_ACCESS_TOKEN') }
      : {}),
    environment,
    requestTimeoutMs: boundedInteger(env, 'HUGOMEMO_QA_REQUEST_TIMEOUT_MS', 8_000, 250, 60_000),
    maxResponseBytes: boundedInteger(env, 'HUGOMEMO_QA_MAX_RESPONSE_BYTES', 4 * 1024 * 1024, 16 * 1024, 32 * 1024 * 1024),
    stateMaxAgeMs: boundedInteger(env, 'HUGOMEMO_QA_STATE_MAX_AGE_MS', 5_000, 250, 120_000),
    ...(bridgeUrl ? { bridgeUrl } : {}),
    ...(stringValue(env, 'HUGOMEMO_QA_BRIDGE_TOKEN')
      ? { bridgeToken: stringValue(env, 'HUGOMEMO_QA_BRIDGE_TOKEN') }
      : {}),
    ...(stateFile ? { stateFile: resolve(stateFile) } : {}),
    ...(controlUrl ? { controlUrl } : {}),
    ...(stringValue(env, 'HUGOMEMO_QA_CONTROL_TOKEN')
      ? { controlToken: stringValue(env, 'HUGOMEMO_QA_CONTROL_TOKEN') }
      : {}),
    allowMutations,
    allowRemoteControl,
    artifactRoot: resolve(stringValue(env, 'HUGOMEMO_QA_ARTIFACT_ROOT') ?? '.qa-runs'),
  };
}

export function isLoopbackUrl(url: URL): boolean {
  return isLoopback(url);
}
