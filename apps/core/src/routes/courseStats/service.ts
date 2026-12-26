import { lastQuad } from '@next/utils';

import type { Graduation } from '@/models/Graduation.js';

import { GraduationHistoryModel } from '@/models/GraduationHistory.js';
import { HistoryModel } from '@/models/History.js';

export async function getCrDistribution(points: number, interval: number) {
  const { year, quad } = lastQuad();
  const coefficientsKey = `coefficients.${year}.${quad}`;

  const pipeline: any = [
    {
      $match: {
        active: { $ne: false },
        [coefficientsKey]: { $exists: true },
      },
    },
    { $project: { value: `$${coefficientsKey}` } },
    {
      $group: {
        _id: createDistributionGroup(points, interval),
        total: { $sum: 1 },
        point: { $avg: '$value.cr_acumulado' },
      },
    },
    {
      $sort: { point: 1 },
    },
  ];

  const distribution = await HistoryModel.aggregate(pipeline);

  return distribution;
}

export async function findLatestHistory(ras: number[]) {
  const lastHistory = await HistoryModel.findOne({
    ra: { $in: ras },
    active: { $ne: false },
    disciplinas: { $ne: [] },
  }).sort({ updatedAt: -1 });

  return lastHistory;
}

export async function findOneGraduation(grade: string, curso: string) {
  const graduation = await GraduationHistoryModel.findOne({
    curso,
    grade,
    active: { $ne: false },
  }).lean<Graduation>();

  return graduation;
}

export async function getGraduationHistory(ras: number[]) {
  const history = await GraduationHistoryModel.find({
    ra: { $in: ras },
    active: { $ne: false },
  }).lean();

  return history;
}

function createDistributionGroup(totalPoints: number, inc: number) {
  // i still dont know what this code serves for
  const branches = [...Array.from({ length: totalPoints }).keys()].map((k) => ({
    case: {
      // select where the cr_acumulado is less than inc * k
      $lt: ['$value.cr_acumulado', inc * k],
    },
    then: inc * k,
  }));

  return {
    $switch: {
      branches,
      default: inc * totalPoints,
    },
  };
}
