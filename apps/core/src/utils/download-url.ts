import { Config } from '@/config.js';

const UNIVERSITY_DOMAIN = 'ufabc.edu.br';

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

export function isUniversityUrl(value: string): boolean {
  const url = parseHttpsUrl(value);

  if (url === null) {
    return false;
  }

  return (
    url.hostname === UNIVERSITY_DOMAIN ||
    url.hostname.endsWith(`.${UNIVERSITY_DOMAIN}`)
  );
}

export function isCmccPlanUrl(value: string): boolean {
  const url = parseHttpsUrl(value);

  if (url === null) {
    return false;
  }

  return url.hostname === new URL(Config.CMCC_URL).hostname;
}
