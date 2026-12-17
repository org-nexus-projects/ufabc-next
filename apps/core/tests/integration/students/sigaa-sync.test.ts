import { expect, it, vi } from 'vitest';

import { StudentGenerator } from '../../generators/student-generator.ts';
import { api, sigaa, ufabcParser, webhookSecret } from '../../setup.ts';

const generate = new StudentGenerator();

it('saves the student history after an access to SIGAA', async () => {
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

  const sync = await api.post('/v2/students/sigaa', student, {
    'session-id': access.sessionId,
    'view-id': access.viewId,
  });

  expect(sync).toEqual({ body: { status: 'success' }, status: 202 });
  expect(ufabcParser.snapshot().state.syncs[access.sessionId]?.viewState).toBe(
    access.viewId
  );

  const historyBeforeDelivery = await portal.get('/courseStats/user/grades');
  expect(historyBeforeDelivery.body).toBeNull();

  const webhook = await api.post('/v2/webhooks/ufabc-parser', delivery, {
    'x-api-key': webhookSecret,
    'x-webhook-delivery-id': delivery.deliveryId,
    'x-webhook-event': delivery.event,
    'x-webhook-timestamp': delivery.timestamp,
  });

  expect(webhook.status).toBe(200);

  await vi.waitFor(
    async () => {
      const enrollments = await portal.get('/entities/enrollments');
      expect(enrollments.body).toHaveLength(delivery.data.components.length);
    },
    { interval: 200, timeout: 20_000 }
  );

  const history = await portal.get('/courseStats/user/grades');
  expect(history.body.docs).toHaveLength(1);
  expect(history.body.docs[0]).toMatchObject({
    disciplinas: delivery.data.components.map((component) => ({
      ano: Number(component.year),
      codigo: component.UFCode,
      conceito: component.grade,
      creditos: component.credits,
      disciplina: component.name,
      periodo: component.period,
    })),
    ra: student.ra,
  });

  const saved = await api.get('/v2/students', {
    login: student.login,
    'session-id': access.sessionId,
  });
  expect(saved.body).toMatchObject({
    graduations: [
      {
        ca: delivery.data.coefficients.ca,
        cp: delivery.data.coefficients.cp,
        cr: delivery.data.coefficients.cr,
        name: delivery.data.student.course,
      },
    ],
    ra: student.ra,
  });
});

it('refuses a session that SIGAA does not recognize', async () => {
  const student = generate.student();
  const access = generate.sigaaAccess();

  const sync = await api.post('/v2/students/sigaa', student, {
    'session-id': access.sessionId,
    'view-id': access.viewId,
  });

  expect(sync.status).toBe(403);
  expect(ufabcParser.snapshot().state.syncs).not.toHaveProperty(
    access.sessionId
  );

  const history = await api.loginAs(student).get('/courseStats/user/grades');
  expect(history.body).toBeNull();
});
