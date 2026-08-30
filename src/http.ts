import { QaError } from './errors.js';

export type FetchLike = (input: string | URL, init?: RequestInit) => Promise<Response>;

export interface SafeHttpClientOptions {
  readonly bearerToken?: string;
  readonly defaultHeaders?: Readonly<Record<string, string>>;
  readonly timeoutMs: number;
  readonly maxResponseBytes: number;
  readonly maxRequestBytes?: number;
  readonly fetchFn?: FetchLike;
}

export class SafeHttpClient {
  private readonly fetchFn: FetchLike;

  constructor(
    private readonly baseUrl: URL,
    private readonly options: SafeHttpClientOptions,
  ) {
    this.fetchFn = options.fetchFn ?? ((input, init) => fetch(input, init));
  }

  async get<T>(path: string): Promise<T> {
    return this.request<T>('GET', path);
  }

  async post<T>(path: string, body: unknown): Promise<T> {
    return this.request<T>('POST', path, body);
  }

  private buildUrl(path: string): URL {
    if (!path.startsWith('/') || path.startsWith('//') || path.includes('://')) {
      throw new QaError('invalid_api_path');
    }
    return new URL(path, this.baseUrl);
  }

  private async request<T>(method: string, path: string, body?: unknown): Promise<T> {
    const url = this.buildUrl(path);
    const headers: Record<string, string> = {
      Accept: 'application/json',
      ...this.options.defaultHeaders,
    };
    if (this.options.bearerToken) headers.Authorization = `Bearer ${this.options.bearerToken}`;
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const serializedBody = body === undefined ? undefined : JSON.stringify(body);
    if (serializedBody !== undefined && Buffer.byteLength(serializedBody, 'utf8') > (this.options.maxRequestBytes ?? 128 * 1024)) {
      throw new QaError('request_too_large');
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), this.options.timeoutMs);
    try {
      const response = await this.fetchFn(url, {
        method,
        headers,
        ...(serializedBody === undefined ? {} : { body: serializedBody }),
        signal: controller.signal,
      });
      const contentLength = response.headers.get('content-length');
      if (contentLength && Number(contentLength) > this.options.maxResponseBytes) {
        throw new QaError('response_too_large');
      }
      const text = await response.text();
      if (Buffer.byteLength(text, 'utf8') > this.options.maxResponseBytes) {
        throw new QaError('response_too_large');
      }
      if (!response.ok) {
        throw new QaError(statusCode(response.status), {
          status: response.status,
          retryable: response.status === 408 || response.status === 429 || response.status >= 500,
        });
      }
      if (!text) return undefined as T;
      try {
        return JSON.parse(text) as T;
      } catch {
        throw new QaError('invalid_json_response');
      }
    } catch (error) {
      if (error instanceof QaError) throw error;
      if (error instanceof DOMException && error.name === 'AbortError') {
        throw new QaError('api_timeout', { retryable: true });
      }
      throw new QaError('api_unreachable', { retryable: true });
    } finally {
      clearTimeout(timeout);
    }
  }
}

function statusCode(status: number): string {
  if (status === 401) return 'unauthorized';
  if (status === 403) return 'forbidden';
  if (status === 404) return 'not_found';
  if (status === 408) return 'api_timeout';
  if (status === 429) return 'rate_limited';
  if (status >= 500) return 'api_unavailable';
  return 'api_request_failed';
}
