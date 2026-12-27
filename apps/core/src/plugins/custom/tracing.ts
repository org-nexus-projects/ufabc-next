import type { FastifyBaseLogger, FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { fastifyPlugin as fp } from 'fastify-plugin';

import { redactHeaders, redactQuery, redactUrl } from '@next/logger/redaction';

import { TRACING_DIRECTION, TRACING_MESSAGES } from '@/constants.js';

declare module '@fastify/request-context' {
  interface RequestContextData {
    log: FastifyBaseLogger;
  }
}

export default fp(async (app: FastifyInstance) => {
  app.addHook('onRequest', async (request: FastifyRequest) => {
    request.requestContext.set('log', request.log);

    request.log.info(
      {
        direction: TRACING_DIRECTION.INCOMING,
        method: request.method,
        url: redactUrl(request.url),
        headers: redactHeaders(request.headers),
        queryParams: redactQuery(request.query),
      },
      TRACING_MESSAGES.INCOMING_REQUEST
    );
  });

  app.addHook('onResponse', async (request: FastifyRequest, reply: FastifyReply) => {
    const status = reply.statusCode;

    const logData = {
      direction: TRACING_DIRECTION.OUTGOING,
      method: request.method,
      path: redactUrl(request.url),
      status,
      duration: reply.elapsedTime,
      headers: redactHeaders(reply.getHeaders()),
      userAgent: request.headers['user-agent'],
      ip: request.ip,
      queryParams: redactQuery(request.query),
      params: request.params,
    };

    const hasError = !!reply.error;

    if (status >= 500) {
      request.log.error(
        { ...logData, ...(hasError && { error: reply.error }) },
        TRACING_MESSAGES.OUTGOING_RESPONSE_WITH_5XX_STATUS
      );
    } else if (status >= 400) {
      request.log.warn(
        { ...logData, ...(hasError && { error: reply.error }) },
        TRACING_MESSAGES.OUTGOING_RESPONSE_WITH_4XX_STATUS
      );
    } else {
      request.log.info(logData, TRACING_MESSAGES.OUTGOING_RESPONSE);
    }
  });
});
