import { lastQuad } from '@next/utils';

import type { StudentCourseEntry } from '@/connectors/ufabc-parser.js';
import type { Graduation } from '@/models/Graduation.js';
import { GraduationHistoryModel } from '@/models/GraduationHistory.js';
import { HistoryModel } from '@/models/History.js';
import type { StudentCourseEntryResponse } from '@/schemas/courseStats.js';

export async function getCrDistribution(points: number, interval: number) {
  const { year, quad } = lastQuad();
  const coefficientsKey = `coefficients.${year}.${quad}`;

  const pipeline: any = [
    {
      $match: { [coefficientsKey]: { $exists: true } },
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

export async function findLatestHistory(ra: number) {
  const lastHistory = await HistoryModel.findOne({
    ra,
    disciplinas: { $ne: [] },
  }).sort({ updatedAt: -1 });

  return lastHistory;
}

export async function findOneGraduation(grade: string, curso: string) {
  const graduation = await GraduationHistoryModel.findOne({
    curso,
    grade,
  }).lean<Graduation>();

  return graduation;
}

export async function getGraduationHistory(ra: number) {
  const history = await GraduationHistoryModel.find({
    ra,
  }).lean();

  return history;
}

type StoredGraduationHistory = {
  curso: string;
  grade: string;
  coefficients: Record<string, unknown>;
};

type CourseEntryInput = {
  courses: StudentCourseEntry[];
  histories: StoredGraduationHistory[];
};

export class StudentCourseEntryService {
  listEntries(input: CourseEntryInput): StudentCourseEntryResponse[] {
    if (input.courses.length === 0) {
      return this.listFromHistories(input.histories);
    }

    const entries: StudentCourseEntryResponse[] = [];

    for (const course of input.courses) {
      const history = this.pickHistoryForCourse(course, input.histories);
      const points = history ? this.getHistoryPoints(history.coefficients) : [];

      entries.push({
        campus: course.campus,
        coefficients: points.at(-1) ?? null,
        course: course.course,
        entryPeriod: course.entryPeriod,
        history: points,
        modality: course.modality,
        season: course.season,
        shift: course.shift,
        studentCourseKey: course.studentCourseKey,
        studentHistoryKey: course.studentHistoryKey,
      });
    }

    return entries;
  }

  private listFromHistories(
    histories: StoredGraduationHistory[]
  ): StudentCourseEntryResponse[] {
    const seen = new Set<string>();
    const entries: StudentCourseEntryResponse[] = [];

    for (const history of histories) {
      const key = this.normalizeCourseName(history.curso);

      if (seen.has(key)) {
        continue;
      }

      seen.add(key);

      const points = this.getHistoryPoints(history.coefficients);
      const latest = points.at(-1) ?? null;
      const isCampus = history.grade === 'sa' || history.grade === 'sbc';

      entries.push({
        campus: isCampus ? history.grade : null,
        coefficients: latest,
        course: history.curso,
        entryPeriod: null,
        history: points,
        modality: null,
        season: latest?.season ?? null,
        shift: null,
        studentCourseKey: null,
        studentHistoryKey: null,
      });
    }

    return entries;
  }

  private pickHistoryForCourse(
    course: StudentCourseEntry,
    histories: StoredGraduationHistory[]
  ) {
    const normalizedCourse = this.normalizeCourseName(course.course);
    let candidates = histories.filter(
      (history) => this.normalizeCourseName(history.curso) === normalizedCourse
    );

    if (course.campus) {
      const byCampus = candidates.filter(
        (history) => history.grade?.toLowerCase() === course.campus
      );

      if (byCampus.length > 0) {
        candidates = byCampus;
      }
    }

    if (candidates.length === 0) {
      return null;
    }

    return candidates.reduce((latest, current) => {
      const latestSeason = this.getHistoryPoints(latest.coefficients).at(
        -1
      )?.season;
      const currentSeason = this.getHistoryPoints(current.coefficients).at(
        -1
      )?.season;

      return (currentSeason ?? '') > (latestSeason ?? '') ? current : latest;
    });
  }

  private normalizeCourseName(name: string | null | undefined) {
    if (!name) {
      return '';
    }

    return name.trim().replaceAll(/\s+/g, ' ').toLowerCase();
  }

  private getHistoryPoints(coefficients: Record<string, unknown>) {
    const points: { season: string; cr: number; ca: number; cp: number }[] = [];

    for (const year of Object.keys(coefficients ?? {})) {
      const quads = coefficients[year] as Record<string, unknown>;

      for (const quad of Object.keys(quads ?? {})) {
        const entry = quads[quad] as {
          cr_acumulado: number;
          ca_acumulado: number;
          cp_acumulado: number;
        } | null;

        if (!entry) {
          continue;
        }

        points.push({
          ca: entry.ca_acumulado,
          cp: entry.cp_acumulado,
          cr: entry.cr_acumulado,
          season: `${year}:${quad}`,
        });
      }
    }

    points.sort((left, right) => left.season.localeCompare(right.season));

    return points;
  }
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
