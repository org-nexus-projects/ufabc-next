import fastify from 'fastify';

type DirectMessage = {
  whatsapp: string;
  idempotencyKey: string;
  text: string;
};

export async function startCommunicationsEmulator() {
  const server = fastify();
  const requests: DirectMessage[] = [];
  const heldReplies = new Map<
    string,
    ReturnType<typeof Promise.withResolvers<void>>
  >();
  const token = 'communications-integration-token';

  server.post<{ Body: DirectMessage }>(
    '/v2/messages/direct',
    async (request, reply) => {
      if (request.headers['x-internal-token'] !== token)
        return reply.code(401).send();

      requests.push(request.body);
      await heldReplies.get(request.body.whatsapp)?.promise;
      return reply.code(202).send({ status: 'queued' });
    }
  );

  const url = await server.listen({ host: '127.0.0.1', port: 0 });

  return {
    url,
    token,
    requests,
    holdReply(whatsapp: string) {
      const gate = Promise.withResolvers<void>();
      heldReplies.set(whatsapp, gate);
      return () => {
        heldReplies.delete(whatsapp);
        gate.resolve();
      };
    },
    async close() {
      for (const gate of heldReplies.values()) gate.resolve();
      await server.close();
    },
  };
}
