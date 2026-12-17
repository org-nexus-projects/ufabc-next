import type { FastifyInstance, InjectOptions } from 'fastify';

type Headers = Record<string, string>;

export class ClientRequest {
  private readonly app: FastifyInstance;
  private readonly headers: Headers;

  constructor(app: FastifyInstance, headers: Headers = {}) {
    this.app = app;
    this.headers = headers;
  }

  loginAs(student: { login: string; ra: number }) {
    const token = this.app.jwt.sign({
      _id: '',
      confirmed: true,
      email: `${student.login}@example.com`,
      permissions: [],
      ra: student.ra,
    });

    return new ClientRequest(this.app, { authorization: `Bearer ${token}` });
  }

  async get(url: string, headers: Headers = {}) {
    return await this.send({ headers, method: 'GET', url });
  }

  async post(url: string, payload: object, headers: Headers = {}) {
    return await this.send({ headers, method: 'POST', payload, url });
  }

  private async send(options: InjectOptions) {
    const response = await this.app.inject({
      ...options,
      headers: { ...this.headers, ...options.headers },
    });

    return { body: response.json(), status: response.statusCode };
  }
}
