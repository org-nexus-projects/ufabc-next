import { defineEmulator } from 'emulate';

export type UfabcParserState = {
  syncs: Partial<Record<string, { requesterKey: string; viewState: string }>>;
};

export const ufabcParserDefinition = defineEmulator({
  name: 'ufabc-parser',
  state: (): UfabcParserState => ({ syncs: {} }),
  setup({ app, state }) {
    app.get('/v2/components/enrolled', (c) => c.json([]));

    app.post('/v2/students', (c) => {
      const sessionId = c.req.header('session-id') ?? '';
      const viewState = c.req.header('view-state') ?? '';
      const requesterKey = c.req.header('requester-key') ?? '';
      if ([sessionId, viewState, requesterKey].includes('')) {
        return c.json({ error: 'missing_headers' }, 400);
      }

      state.syncs[sessionId] = { requesterKey, viewState };
      return c.json({ message: 'accepted' }, 202);
    });
  },
});
