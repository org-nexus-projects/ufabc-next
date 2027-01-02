import nock from 'nock';

const STORAGE_URL = 'https://files.parser.test';

export const parserMock = {
  cleanup: () => {
    nock.cleanAll();
  },
  setupFileDownload: (
    parserUrl: string,
    file: { componentFileKey: string; componentKey: string; content: string }
  ) => {
    nock(parserUrl)
      .get(
        `/v2/components/${file.componentKey}/files/${file.componentFileKey}/download`
      )
      .reply(200, {
        expiresInSeconds: 900,
        url: `${STORAGE_URL}/${file.componentFileKey}`,
      });

    return nock(STORAGE_URL)
      .get(`/${file.componentFileKey}`)
      .reply(200, Buffer.from(file.content));
  },
  setupFilesSync: (
    parserUrl: string,
    body: nock.DataMatcherMap,
    response: { code?: string; status: number }
  ) =>
    nock(parserUrl)
      .post('/v2/components/files', body)
      .reply(
        response.status,
        response.code ? { code: response.code } : undefined
      ),
};
