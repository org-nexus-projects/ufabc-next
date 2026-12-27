import { ComponentsRepository } from '@/repositories/components-repository.js';
import type { ComponentEnrollments } from '@/schemas/v2/webhook/ufabc-parser.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class ComponentEnrollmentsService extends BaseService {
  private readonly componentsRepository: ComponentsRepository;

  constructor(context: AppContext) {
    super(context);
    this.componentsRepository = new ComponentsRepository(context);
  }

  async updateFromParser({
    capturedAt,
    componentKey,
    season,
    studentIds,
  }: ComponentEnrollments) {
    const component = await this.componentsRepository.findLeanByOriginKey(
      componentKey,
      season
    );

    if (!component) {
      throw new Error(`Component ${componentKey} not found in ${season}`);
    }

    const updated = await this.componentsRepository.updateEnrolledStudents({
      capturedAt: new Date(capturedAt),
      componentId: component._id,
      studentIds,
    });

    if (!updated) {
      this.logger.info(
        { capturedAt, componentKey, season },
        'Ignoring enrollments that are not newer than the saved ones'
      );
    }

    return { componentKey, updated };
  }
}
