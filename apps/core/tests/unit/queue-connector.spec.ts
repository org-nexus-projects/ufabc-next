import { describe, expect, it, vi } from 'vitest';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { JOB_NAMES } from '@/constants.js';
import { ProcessSingletonNotRegistered } from '@/errors/custom-errors.js';
import { AppContext } from '@/utils/context.js';
import { jobManager } from '@/utils/job-manager.js';

describe('QueueConnector', () => {
  it('fails when the job manager was not registered', () => {
    expect(() => new QueueConnector(new AppContext())).toThrow(
      ProcessSingletonNotRegistered
    );
  });

  it('stamps the trace id of the context on the payload', async () => {
    const dispatch = vi.fn();
    jobManager.register({ dispatch } as never);
    const data = { teacherId: 'teacher-id' };

    const queueConnector = new QueueConnector(new AppContext('trace-id'));
    await queueConnector.dispatch(JOB_NAMES.TEACHER_SUMMARY, data);

    expect(dispatch).toHaveBeenCalledWith(
      JOB_NAMES.TEACHER_SUMMARY,
      { globalTraceId: 'trace-id', teacherId: 'teacher-id' },
      undefined
    );
    expect(data).toEqual({ teacherId: 'teacher-id' });
  });

  it('stamps the trace id on every job of a flow', async () => {
    const dispatchFlow = vi.fn();
    jobManager.register({ dispatchFlow } as never);

    const queueConnector = new QueueConnector(new AppContext('trace-id'));
    await queueConnector.dispatchFlow({
      children: [
        { data: { file: 'a.pdf' }, name: 'child', queueName: 'children' },
      ],
      name: 'parent',
      queueName: 'parents',
    });

    expect(dispatchFlow).toHaveBeenCalledWith({
      children: [
        {
          data: { file: 'a.pdf', globalTraceId: 'trace-id' },
          name: 'child',
          queueName: 'children',
        },
      ],
      data: { globalTraceId: 'trace-id' },
      name: 'parent',
      queueName: 'parents',
    });
  });
});
