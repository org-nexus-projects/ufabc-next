import { redactQuery, redactUrl } from '@next/logger/redaction';
import type {
  FastifyError,
  FastifyInstance,
  FastifyReply,
  FastifyRequest,
} from 'fastify';
import { fastifyPlugin as fp } from 'fastify-plugin';
import { FetchError } from 'ofetch';

import { NextError } from '@/errors/base-error.js';
import {
  ExternalServiceFailed,
  UnexpectedError,
} from '@/errors/custom-errors.js';

export default fp(
  (app: FastifyInstance) => {
    app.setErrorHandler(
      (error: FastifyError, request: FastifyRequest, reply: FastifyReply) => {
        reply.error = error as Error;

        const requestContext = {
          method: request.method,
          params: request.params,
          query: redactQuery(request.query),
          url: redactUrl(request.url),
        };

        if (error.validation) {
          const validationError = error as Error & { validation: unknown[] };

          request.log.warn(
            { error: validationError, request: requestContext },
            validationError.message
          );

          reply.status(400);
          reply.send({
            error: 'Bad Request',
            message: validationError.message,
            statusCode: 400,
            validation: validationError.validation,
          });
          return;
        }

        if (error instanceof NextError) {
          request.log.warn(
            { error, request: requestContext },
            error.description
          );

          const httpBody = error.toHttp();
          reply.status(httpBody.statusCode);
          reply.send({
            ...httpBody,
            error: httpBody.title,
            message: httpBody.description,
          });
          return;
        }

        const hasHttpStatus =
          typeof error.statusCode === 'number' &&
          error.statusCode >= 400 &&
          error.statusCode < 600;

        if (error instanceof FetchError || !hasHttpStatus) {
          request.log.error({ error, request: requestContext }, error.message);

          const publicError =
            error instanceof FetchError
              ? new ExternalServiceFailed()
              : new UnexpectedError();
          const httpBody = publicError.toHttp();
          reply.status(httpBody.statusCode);
          reply.send({
            ...httpBody,
            error: httpBody.title,
            message: httpBody.description,
          });
          return;
        }

        const { statusCode = 500 } = error;

        if (statusCode >= 500) {
          request.log.error({ error, request: requestContext }, error.message);
        } else {
          request.log.warn({ error, request: requestContext }, error.message);
        }

        reply.status(statusCode);
        reply.send({
          error: error.name,
          message: error.message,
          statusCode,
        });
      }
    );
  },
  { name: 'error-handler' }
);
