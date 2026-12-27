const SENSITIVE_HEADER_KEYS = new Set([
  'authorization',
  'cookie',
  'set-cookie',
  'x-api-key',
  'x-internal-token',
]);

export function sanitizeHeaders(
  headers: Headers | Record<string, unknown> | undefined
): Record<string, unknown> | undefined {
  if (!headers) {
    return headers;
  }

  const entries =
    headers instanceof Headers
      ? Array.from(headers.entries())
      : Object.entries(headers);

  const sanitizedEntries = entries.map(([headerKey, headerValue]) =>
    SENSITIVE_HEADER_KEYS.has(headerKey.toLowerCase())
      ? [headerKey, '[REDACTED]']
      : [headerKey, headerValue]
  );

  return Object.fromEntries(sanitizedEntries);
}

export function serializeQueryParams(query: unknown): string | undefined {
  if (!query || typeof query !== 'object' || Object.keys(query).length === 0) {
    return undefined;
  }

  return JSON.stringify(query);
}

const SECRET_FIELDS = [
  'access_token',
  'authorization',
  'cookie',
  'id_token',
  'password',
  'refresh_token',
  'secret',
  'sesskey',
  'token',
  'wstoken',
  'x-amz-security-token',
  'x-api-key',
  'x-debug-token',
  'x-internal-token',
].join('|');

const SECRET_URL_PARAMS = `${SECRET_FIELDS}|code|x-amz-signature`;

const SECRET_URL_PARAM_PATTERN = new RegExp(
  `([?&](?:${SECRET_URL_PARAMS})=)[^&#"\\\\\\s]+`,
  'gi'
);
const SECRET_FIELD_PATTERN = new RegExp(
  `(\\\\*"(?:${SECRET_FIELDS})\\\\*":\\\\*")[^"\\\\]+`,
  'gi'
);
const JWT_PATTERN = /eyJ[\w-]+\.[\w-]+\.[\w-]+/g;

export function redactSecrets(logLine: string): string {
  return logLine
    .replace(SECRET_URL_PARAM_PATTERN, '$1[REDACTED]')
    .replace(SECRET_FIELD_PATTERN, '$1[REDACTED]')
    .replace(JWT_PATTERN, '[REDACTED]');
}
