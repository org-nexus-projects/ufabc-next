import type { FastifyInstance } from 'fastify';

export type TestUser = {
  _id: string;
  confirmed: boolean;
  email: string;
  permissions: string[];
  ra: number;
};

export class ClientRequest {
  constructor(
    private readonly app: FastifyInstance,
    private readonly token?: string
  ) {}

  loginAs(user: TestUser) {
    return new ClientRequest(this.app, this.app.jwt.sign(user));
  }

  async post(url: string, body: Record<string, unknown>) {
    const response = await this.app.inject({
      headers:
        this.token === undefined
          ? {}
          : { authorization: `Bearer ${this.token}` },
      method: 'POST',
      payload: body,
      url: `/v2${url}`,
    });
    return { body: response.json(), status: response.statusCode };
  }
}
