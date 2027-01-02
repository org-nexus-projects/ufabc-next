import { Config } from '@/config.js';

function parseHttpsUrl(value: string): URL | null {
  if (!URL.canParse(value)) {
    return null;
  }

  const url = new URL(value);
  const hasCredentials = url.username !== '' || url.password !== '';

  if (url.protocol !== 'https:' || url.port !== '' || hasCredentials) {
    return null;
  }

  return url;
}

export function isCmccPlanUrl(value: string): boolean {
  const url = parseHttpsUrl(value);

  if (url === null) {
    return false;
  }

  return url.hostname === new URL(Config.CMCC_URL).hostname;
}
