import type { Types } from 'mongoose';

import { ComponentPlanModel } from '@/models/ComponentPlan.js';
import type { ComponentPlan } from '@/models/ComponentPlan.js';

import { BaseRepository } from './base-repository.js';

export type ExtractedPlan = {
  component: Types.ObjectId;
  planning: ComponentPlan['planning'];
  schedule: { date: string; lesson: string }[];
  timetable: (string | null)[];
};

export class ComponentPlansRepository extends BaseRepository {
  async findLatestByComponent(componentId: string) {
    this.logger.debug({ componentId }, 'Finding latest component plan');

    return await ComponentPlanModel.findOne({ component: componentId })
      .sort({ extractedAt: -1 })
      .lean<ComponentPlan>();
  }

  async upsertByArchive(archiveId: Types.ObjectId, plan: ExtractedPlan) {
    this.logger.debug({ archiveId }, 'Upserting component plan');

    await ComponentPlanModel.updateOne(
      { archive: archiveId },
      { $set: { ...plan, extractedAt: new Date() } },
      { upsert: true }
    );
  }
}
