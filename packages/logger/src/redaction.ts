const SENSITIVE_HEADER_NAMES = [
  'api-key',
  'authorization',
  'cookie',
  'proxy-authorization',
  'sess-key',
  'sesskey',
  'session-id',
  'sessionid',
  'set-cookie',
  'x-api-key',
  'x-debug-token',
  'x-internal-token',
];

const SENSITIVE_PARAM_NAMES = [
  'access_token',
  'api_key',
  'code',
  'sesskey',
  'token',
  'wstoken',
  'x-amz-signature',
];

const SENSITIVE_HEADERS = new Set(SENSITIVE_HEADER_NAMES);

const SENSITIVE_PARAMS = new Set(SENSITIVE_PARAM_NAMES);

const SENSITIVE_PARAM_PATTERN = new RegExp(
  `([?&](?:${SENSITIVE_PARAM_NAMES.join('|')})=)[^&#\\s"]+`,
  'giu'
);

export const REDACTED_VALUE = '***';

export const REDACTED_PATHS = SENSITIVE_HEADER_NAMES.flatMap((headerName) => [
  `headers["${headerName}"]`,
  `*.headers["${headerName}"]`,
]);

type HeadersInput = Headers | Record<string, unknown>;

function listHeaderEntries(headers: HeadersInput): Array<[string, unknown]> {
  if (headers instanceof Headers) {
    return [...headers.entries()];
  }

  return Object.entries(headers);
}

export function redactUrl(url: string): string {
  return url.replaceAll(SENSITIVE_PARAM_PATTERN, `$1${REDACTED_VALUE}`);
}

export function redactHeaders(headers: HeadersInput = {}) {
  const redacted: Record<string, unknown> = {};

  for (const [key, value] of listHeaderEntries(headers)) {
    const headerName = key.toLowerCase();

    if (SENSITIVE_HEADERS.has(headerName)) {
      redacted[key] = REDACTED_VALUE;
      continue;
    }

    if (headerName === 'location' && typeof value === 'string') {
      redacted[key] = redactUrl(value);
      continue;
    }

    redacted[key] = value;
  }

  return redacted;
}

export function redactQuery(query: unknown): string | undefined {
  if (!query || typeof query !== 'object' || Object.keys(query).length === 0) {
    return undefined;
  }

  const redacted: Record<string, unknown> = {};

  for (const [key, value] of Object.entries(query)) {
    if (SENSITIVE_PARAMS.has(key.toLowerCase())) {
      redacted[key] = REDACTED_VALUE;
      continue;
    }

    redacted[key] = value;
  }

  return JSON.stringify(redacted);
}

type SerializedError = { message: string; stack?: string };

export function redactError<T>(error: T): T {
  if (!isSerializedError(error)) {
    return error;
  }

  return {
    ...error,
    message: redactUrl(error.message),
    stack: redactUrl(error.stack ?? ''),
  };
}

function isSerializedError(error: unknown): error is SerializedError {
  return (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  );
}
