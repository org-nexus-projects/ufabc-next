import { expect, it, vi } from 'vitest';

import { StudentGenerator } from '../generators/student-generator.ts';
import { api, app, sigaa, ufabcParser, webhookSecret } from '../setup.ts';
import { openExtensionBrowser } from '../tools/extension-browser.ts';

const generate = new StudentGenerator();

it('saves the history of a student who opens SIGAA with the extension', async () => {
  const student = generate.student();
  const access = generate.sigaaAccess();
  const delivery = generate.studentSynced(student);
  const portal = api.loginAs(student);
  const snapshot = sigaa.snapshot();
  snapshot.state.sessions[access.sessionId] = {
    ...student,
    viewId: access.viewId,
  };
  await sigaa.restore(snapshot);
  await app.listen({ host: '127.0.0.1', port: 4603 });

  const browser = await openExtensionBrowser(sigaa.url);
  const page = await browser.openSigaa(access.sessionId);

  await page.getByText('Sincronizado com sucesso!').waitFor();
  await browser.close();
  expect(ufabcParser.snapshot().state.syncs[access.sessionId]?.viewState).toBe(
    access.viewId
  );

  const webhook = await api.post('/v2/webhooks/ufabc-parser', delivery, {
    'x-api-key': webhookSecret,
    'x-webhook-delivery-id': delivery.deliveryId,
    'x-webhook-event': delivery.event,
    'x-webhook-timestamp': delivery.timestamp,
  });

  expect(webhook.status).toBe(200);

  const history = await vi.waitUntil(
    async () => {
      const response = await portal.get('/courseStats/user/grades');
      return response.body;
    },
    { interval: 200, timeout: 20_000 }
  );
  expect(history.docs).toHaveLength(1);
  expect(history.docs[0]).toMatchObject({
    disciplinas: delivery.data.components.map((component) => ({
      codigo: component.UFCode,
      conceito: component.grade,
      disciplina: component.name,
    })),
    ra: student.ra,
  });

  const saved = await api.get('/v2/students', {
    login: student.login,
    'session-id': access.sessionId,
  });
  expect(saved.body).toMatchObject({
    graduations: [{ cr: delivery.data.coefficients.cr }],
    ra: student.ra,
  });
});
