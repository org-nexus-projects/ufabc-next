import { randomUUID } from 'node:crypto';

export class AppContext {
  readonly globalTraceId: string;

  constructor(globalTraceId?: string) {
    this.globalTraceId = globalTraceId ?? randomUUID();
  }
}
