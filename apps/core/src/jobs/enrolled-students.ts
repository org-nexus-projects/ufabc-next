import { defineJob } from '@next/queues/client';
import { currentQuad } from '@next/utils';

import { QueueConnector } from '@/connectors/queue-connector.js';
import { UfabcParserConnector } from '@/connectors/ufabc-parser.js';
import { JOB_NAMES } from '@/constants.js';
import { ComponentModel } from '@/models/Component.js';
import { AppContext } from '@/utils/context.js';

export const enrolledStudentsJob = defineJob(JOB_NAMES.ENROLLED_STUDENTS)
  .handler(async ({ globalTraceId, logger }) => {
    const context = new AppContext(globalTraceId);
    const queueConnector = new QueueConnector(context);
    const tenant = currentQuad();
    const connector = new UfabcParserConnector(context);
    const enrollments = await connector.getEnrolled();

    const enrollmentTasks = Object.entries(enrollments).map(
      ([componentId, students]) => ({
        componentId,
        students,
      })
    );

    logger.info(
      { tenant, count: enrollmentTasks.length },
      'dispatching enrolled students'
    );
    await queueConnector.dispatchFlow({
      name: 'enrolled-students',
      queueName: JOB_NAMES.ENROLLED_STUDENTS,
      children: enrollmentTasks.map((enrollment) => ({
        name: JOB_NAMES.PROCESS_ENROLLED_STUDENTS,
        data: {
          componentId: enrollment.componentId,
          students: enrollment.students,
          tenant,
        },
        opts: {
          removeOnComplete: 1000,
          removeOnFail: 50000,
        },
        queueName: JOB_NAMES.PROCESS_ENROLLED_STUDENTS,
      })),
    });

    return {
      success: true,
      flowStarted: true,
    };
  })
  .every('45 minutes');

export const processEnrollmentJob = defineJob(
  JOB_NAMES.PROCESS_ENROLLED_STUDENTS
).handler(async ({ job, logger }) => {
  const { tenant, componentId, students } = job.data;
  const component = await ComponentModel.findOneAndUpdate(
    {
      disciplina_id: componentId,
      season: tenant,
    },
    {
      $set: {
        alunos_matriculados: students,
      },
    }
  );

  if (!component) {
    logger.warn({ componentId, tenant }, 'component not found');
    return;
  }

  return component.toJSON();
});
