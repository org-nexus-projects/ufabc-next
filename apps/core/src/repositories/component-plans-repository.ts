import { ComponentPlanModel } from '@/models/ComponentPlan.js';
import type { ComponentPlan } from '@/models/ComponentPlan.js';
import type { AppContext } from '@/utils/context.js';

import { BaseRepository } from './base-repository.js';

export type ComponentPlansRepositoryOptions = {
  model?: typeof ComponentPlanModel;
};

export class ComponentPlansRepository extends BaseRepository {
  private readonly model: typeof ComponentPlanModel;

  constructor(
    context: AppContext,
    options: ComponentPlansRepositoryOptions = {}
  ) {
    super(context);
    this.model = options.model ?? ComponentPlanModel;
  }

  async findLatestByComponent(componentId: string) {
    this.logger.debug({ componentId }, 'Finding latest component plan');

    return await this.model
      .findOne({ component: componentId })
      .sort({ extractedAt: -1 })
      .lean<ComponentPlan>();
  }
}
