import { createSign } from 'node:crypto';

const POLL_ATTEMPTS = 30;
const POLL_INTERVAL_MS = 5000;

function getRequiredEnv(name) {
  const value = process.env[name];
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`);
  }
  return value;
}

function encodeJwtPart(value) {
  return Buffer.from(JSON.stringify(value)).toString('base64url');
}

function createServiceAccountAssertion(clientEmail, privateKey) {
  const now = Math.floor(Date.now() / 1000);
  const header = encodeJwtPart({ alg: 'RS256', typ: 'JWT' });
  const claims = encodeJwtPart({
    iss: clientEmail,
    scope: 'https://www.googleapis.com/auth/chromewebstore',
    aud: 'https://oauth2.googleapis.com/token',
    iat: now,
    exp: now + 3600,
  });
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claims}`);
  const signature = signer.sign(privateKey, 'base64url');
  return `${header}.${claims}.${signature}`;
}

async function getAccessToken() {
  const clientEmail = getRequiredEnv('CHROME_SERVICE_ACCOUNT_CLIENT_EMAIL');
  const privateKey = getRequiredEnv(
    'CHROME_SERVICE_ACCOUNT_PRIVATE_KEY'
  ).replaceAll('\\n', '\n');
  const assertion = createServiceAccountAssertion(clientEmail, privateKey);
  const response = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
  });
  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(
      `Could not obtain Chrome Web Store access token (${response.status}): ${responseText}`
    );
  }
  const tokenResponse = JSON.parse(responseText);
  if (!tokenResponse.access_token) {
    throw new Error('Chrome Web Store token response had no access token');
  }
  return tokenResponse.access_token;
}

async function fetchStatus(accessToken, publisherId, extensionId) {
  const response = await fetch(
    `https://chromewebstore.googleapis.com/v2/publishers/${publisherId}/items/${extensionId}:fetchStatus`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );
  const responseText = await response.text();
  if (!response.ok) {
    throw new Error(
      `Chrome Web Store fetchStatus failed (${response.status}): ${responseText}`
    );
  }
  return JSON.parse(responseText);
}

function getReportedVersions(status) {
  const versions = [];
  const channels = [
    ...(status.publishedItemRevisionStatus?.distributionChannels ?? []),
    ...(status.submittedItemRevisionStatus?.distributionChannels ?? []),
  ];
  for (const channel of channels) {
    if (channel.crxVersion) {
      versions.push(channel.crxVersion);
    }
  }
  return versions;
}

function sleep(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function main() {
  const expectedVersion = getRequiredEnv('EXT_VERSION');
  const publisherId = getRequiredEnv('CHROME_PUBLISHER_ID');
  const extensionId = getRequiredEnv('CHROME_EXTENSION_ID');
  const accessToken = await getAccessToken();

  for (let attempt = 1; attempt <= POLL_ATTEMPTS; attempt += 1) {
    const status = await fetchStatus(accessToken, publisherId, extensionId);
    const reportedVersions = getReportedVersions(status);
    if (reportedVersions.includes(expectedVersion)) {
      console.log(
        `Chrome Web Store reports version ${expectedVersion} (${reportedVersions.join(', ')})`
      );
      return;
    }
    if (attempt === POLL_ATTEMPTS) {
      console.error(
        `Chrome Web Store never reported version ${expectedVersion}; reported versions: ${reportedVersions.join(', ') || 'none'}`
      );
      console.error(JSON.stringify(status));
      process.exitCode = 1;
      return;
    }
    await sleep(POLL_INTERVAL_MS);
  }
}

await main();
