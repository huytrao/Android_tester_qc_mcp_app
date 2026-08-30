export class QaError extends Error {
  constructor(
    public readonly code: string,
    public readonly options: { retryable?: boolean; status?: number } = {},
  ) {
    super(code);
    this.name = 'QaError';
  }
}

export interface PublicError {
  code: string;
  retryable: boolean;
}

export function publicError(error: unknown): PublicError {
  if (error instanceof QaError) {
    return { code: error.code, retryable: error.options.retryable === true };
  }
  return { code: 'unexpected_qa_error', retryable: false };
}

export function assertConfigured(condition: unknown, code: string): asserts condition {
  if (!condition) throw new QaError(code);
}
