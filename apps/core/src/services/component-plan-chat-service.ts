import { AIProxyConnector } from '@/connectors/ai-proxy.js';
import {
  ComponentNotFound,
  ComponentPlanNotFound,
} from '@/errors/custom-errors.js';
import { ComponentPlansRepository } from '@/repositories/component-plans-repository.js';
import { ComponentsRepository } from '@/repositories/components-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

type AnswerInput = {
  externalKey: string;
  season: string;
  userMessage: string;
};

export class ComponentPlanChatService extends BaseService {
  private readonly aiConnector: AIProxyConnector;
  private readonly componentsRepository: ComponentsRepository;
  private readonly plansRepository: ComponentPlansRepository;

  constructor(context: AppContext) {
    super(context);
    this.aiConnector = new AIProxyConnector(context);
    this.componentsRepository = new ComponentsRepository(context);
    this.plansRepository = new ComponentPlansRepository(context);
  }

  async answer(input: AnswerInput) {
    let component = await this.componentsRepository.findLeanByOriginKey(
      input.externalKey,
      input.season
    );

    component ??= await this.componentsRepository.findLatestLeanByOriginKey(
      input.externalKey
    );

    if (component === null) {
      throw new ComponentNotFound(input.externalKey);
    }

    const plan = await this.plansRepository.findLatestByComponent(
      String(component._id)
    );

    if (plan === null) {
      throw new ComponentPlanNotFound();
    }

    return await this.aiConnector.requestNaturalResponse({
      classroomCode: component.uf_cod_turma,
      componentName: component.disciplina,
      plan,
      teacherName: component.teoria?.name ?? '',
      userMessage: input.userMessage,
    });
  }
}
