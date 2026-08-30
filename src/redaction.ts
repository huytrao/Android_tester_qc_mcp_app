const SENSITIVE_KEY = /(access[_-]?token|refresh[_-]?token|authorization|cookie|password|secret|api[_-]?key|private[_-]?key|credential|database[_-]?url|dsn)/i;
const PRIVATE_URL = /^https?:\/\/[^/\s]*@|[?&](token|key|secret|signature|auth)=/i;

function redactString(value: string): string {
  return PRIVATE_URL.test(value) ? '[redacted-url]' : value;
}

/** Redact values before they reach MCP content or diagnostic output. */
export function redact(value: unknown, parentKey?: string): unknown {
  if (parentKey && SENSITIVE_KEY.test(parentKey)) return '[redacted]';
  if (typeof value === 'string') return redactString(value);
  if (Array.isArray(value)) return value.map((item) => redact(item));
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, item]) => [key, redact(item, key)]),
    );
  }
  return value;
}

export function safeJson(value: unknown): string {
  return JSON.stringify(redact(value)) ?? '{}';
}
