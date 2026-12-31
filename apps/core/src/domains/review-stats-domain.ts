import type { Concept } from '@/models/History.js';
import type { ReviewDistribution } from '@/repositories/subjects-repository.js';
import type { TeacherReviewDistribution } from '@/repositories/teachers-repository.js';

type DistributionInput = ReviewDistribution | TeacherReviewDistribution;

export type ReviewStatInput = {
  count: number;
  distribution: DistributionInput[];
  eadCount?: number;
};

export type GeneralReview = {
  count: number;
  distribution: Array<{
    conceito: Concept;
    count: number;
    cr_medio: number | null;
    eadCount: number;
  }>;
  eadCount: number;
};

export class ReviewStatsDomain {
  addCrMedio(
    stats: Array<{ amount: number; cr_medio?: number; numeric: number }>
  ) {
    for (const stat of stats) {
      stat.cr_medio = stat.numeric / stat.amount;
    }
  }

  buildGeneral(stats: ReviewStatInput[]): GeneralReview {
    const grouped = new Map<Concept, DistributionInput[]>();
    let count = 0;
    let eadCount = 0;

    for (const stat of stats) {
      count += stat.count;
      eadCount += stat.eadCount ?? 0;

      for (const distribution of stat.distribution) {
        const values = grouped.get(distribution.conceito) ?? [];
        values.push(distribution);
        grouped.set(distribution.conceito, values);
      }
    }

    const distribution = [];
    for (const [conceito, values] of grouped) {
      distribution.push(this.summarize(values, conceito));
    }

    return { count, distribution, eadCount };
  }

  private summarize(values: DistributionInput[], conceito: Concept) {
    let count = 0;
    let amount = 0;
    let eadCount = 0;
    let weightedCr = 0;

    for (const value of values) {
      count += value.count;
      amount += value.amount;
      eadCount += value.eadCount ?? 0;
      if (value.cr_medio !== undefined && value.cr_medio !== null) {
        weightedCr += value.amount * value.cr_medio;
      }
    }

    let crMedio: number | null = null;
    if (amount > 0) {
      crMedio = weightedCr / amount;
    }

    return {
      conceito,
      count,
      cr_medio: crMedio,
      eadCount,
    };
  }
}
