import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';

import { Config } from '../../../src/config.js';

type FakeResponse = {
  status: number;
  body: unknown;
};

export async function startFakeParser() {
  const originalUrl = Config.UFABC_PARSER_URL;
  const responses = new Map<string, FakeResponse>();
  const requests: string[] = [];

  const server = createServer((request, response) => {
    const url = request.url ?? '';
    requests.push(url);
    const fakeResponse = responses.get(url);

    if (!fakeResponse) {
      request.socket.destroy();
      return;
    }

    if (typeof fakeResponse.body === 'string') {
      response.setHeader('content-type', 'text/html');
      response.writeHead(fakeResponse.status);
      response.end(fakeResponse.body);
      return;
    }

    response.setHeader('content-type', 'application/json');
    response.writeHead(fakeResponse.status);
    response.end(JSON.stringify(fakeResponse.body));
  });

  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', resolve);
  });

  const address = server.address() as AddressInfo;
  Config.UFABC_PARSER_URL = `http://127.0.0.1:${address.port}`;

  return {
    requests,
    respond(url: string, status: number, body: unknown) {
      responses.set(url, { body, status });
    },
    async stop() {
      Config.UFABC_PARSER_URL = originalUrl;
      server.closeAllConnections();
      await new Promise<void>((resolve) => {
        server.close(() => {
          resolve();
        });
      });
    },
  };
}

export type FakeParser = Awaited<ReturnType<typeof startFakeParser>>;
