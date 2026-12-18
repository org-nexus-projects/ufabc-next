import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';

type TamanduaiTeacherChatRequest = {
  context: {
    plan: {
      assessment: string;
      methodology: string;
      objectives: string;
      schedule: Array<{ date: string; lesson: string }>;
      season: string;
      syllabus: string;
    } | null;
    subjectName: string | null;
    subjectStats: Array<{
      crProfessor: number | null;
      grades: Array<{ count: number; grade: string }>;
      name: string;
      total: number;
    }>;
    summary: {
      commentsCount: number;
      text: string;
    } | null;
    teacherName: string;
  };
  history: Array<{ content: string; role: string }>;
  question: string;
  service: string;
};

type Reply = { body: unknown; status: number };

const DEFAULT_REPLY: Reply = {
  body: { answer: 'Resposta do emulador.' },
  status: 200,
};

export class TamanduaiEmulator {
  url = '';
  private reply: Reply = DEFAULT_REPLY;
  private requests: TamanduaiTeacherChatRequest[] = [];
  private readonly server = createServer((request, response) => {
    void this.handle(request, response);
  });

  async start() {
    await new Promise<void>((resolve) => {
      this.server.listen(0, '127.0.0.1', resolve);
    });
    const { port } = this.server.address() as AddressInfo;
    this.url = `http://127.0.0.1:${port}`;
  }

  reset() {
    this.reply = DEFAULT_REPLY;
    this.requests = [];
  }

  answerWith(answer: string) {
    this.reply = { body: { answer }, status: 200 };
  }

  failWith(status: number, error: string) {
    this.reply = { body: { code: 'upstream_error', error }, status };
  }

  received() {
    return [...this.requests];
  }

  lastRequest() {
    return this.requests.at(-1);
  }

  private async handle(request: IncomingMessage, response: ServerResponse) {
    let raw = '';
    for await (const chunk of request) {
      raw += String(chunk);
    }
    this.requests.push(JSON.parse(raw) as TamanduaiTeacherChatRequest);

    response.statusCode = this.reply.status;
    response.setHeader('content-type', 'application/json');
    response.end(JSON.stringify(this.reply.body));
  }
}
