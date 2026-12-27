import { ComponentPlanNotFound } from '@/errors/custom-errors.js';
import { ComponentPlanMapper } from '@/mappers/component-plan-mapper.js';
import { ComponentPlansRepository } from '@/repositories/component-plans-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class ComponentPlansService extends BaseService {
  private readonly planMapper = new ComponentPlanMapper();
  private readonly plansRepository: ComponentPlansRepository;

  constructor(context: AppContext) {
    super(context);
    this.plansRepository = new ComponentPlansRepository(context);
  }

  async findLatestPlan(componentId: string) {
    const plan = await this.plansRepository.findLatestByComponent(componentId);

    if (!plan) {
      throw new ComponentPlanNotFound();
    }

    return this.planMapper.toResponse(plan);
  }
}
