import { resolve } from 'node:path';

import { chromium } from 'playwright';

const EXTENSION_PATH = resolve(
  import.meta.dirname,
  '../../../extension/.output/e2e/chrome-mv3'
);
const SIGAA_ORIGIN = 'https://sig.ufabc.edu.br';

export async function openExtensionBrowser(sigaaUrl: string) {
  const context = await chromium.launchPersistentContext('', {
    args: [
      `--disable-extensions-except=${EXTENSION_PATH}`,
      `--load-extension=${EXTENSION_PATH}`,
      '--host-resolver-rules=MAP * ~NOTFOUND , EXCLUDE 127.0.0.1',
    ],
    channel: 'chromium',
  });

  await context.grantPermissions(['local-network-access'], {
    origin: SIGAA_ORIGIN,
  });
  await context.route(`${SIGAA_ORIGIN}/**`, async (route) => {
    const { pathname } = new URL(route.request().url());
    const response = await fetch(`${sigaaUrl}${pathname}`, {
      headers: await route.request().allHeaders(),
    });

    await route.fulfill({
      body: await response.text(),
      contentType: 'text/html',
      status: response.status,
    });
  });

  return {
    close: () => context.close(),
    async openSigaa(sessionId: string) {
      await context.addCookies([
        {
          httpOnly: true,
          name: 'JSESSIONID',
          secure: true,
          url: SIGAA_ORIGIN,
          value: sessionId,
        },
      ]);

      const page = await context.newPage();
      await page.goto(`${SIGAA_ORIGIN}/sigaa/portais/discente/discente.jsf`);
      return page;
    },
  };
}
