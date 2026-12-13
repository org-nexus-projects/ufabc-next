import { lastQuad } from '@next/utils';

import type { StudentVinculo } from '@/connectors/ufabc-parser.js';
import type { Graduation } from '@/models/Graduation.js';
import type { StudentVinculoResponse } from '@/schemas/courseStats.js';

import { GraduationHistoryModel } from '@/models/GraduationHistory.js';
import { HistoryModel } from '@/models/History.js';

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

function normalizeCourseName(name: string | null | undefined) {
  if (!name) {
    return '';
  }
  return name.trim().replaceAll(/\s+/g, ' ').toLowerCase();
}

function getHistoryPoints(coefficients: Record<string, unknown>) {
  const points: { season: string; cr: number; ca: number; cp: number }[] = [];

  for (const year of Object.keys(coefficients ?? {})) {
    const quads = coefficients[year] as Record<string, unknown>;
    for (const quad of Object.keys(quads ?? {})) {
      const entry = quads[quad] as {
        cr_acumulado: number;
        ca_acumulado: number;
        cp_acumulado: number;
      };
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

function pickHistoryForVinculo(
  vinculo: StudentVinculo,
  histories: StoredGraduationHistory[]
) {
  const normalizedCourse = normalizeCourseName(vinculo.course);
  let candidates = histories.filter(
    (history) => normalizeCourseName(history.curso) === normalizedCourse
  );

  // Legacy documents store the graduation year in `grade`; the vínculo ones
  // store the campus, so prefer the document that matches this vínculo.
  if (vinculo.campus) {
    const byCampus = candidates.filter(
      (history) => history.grade?.toLowerCase() === vinculo.campus
    );
    if (byCampus.length > 0) {
      candidates = byCampus;
    }
  }

  if (candidates.length === 0) {
    return null;
  }

  return candidates.reduce((latest, current) => {
    const latestSeason = getHistoryPoints(latest.coefficients).at(-1)?.season;
    const currentSeason = getHistoryPoints(current.coefficients).at(-1)?.season;
    return (currentSeason ?? '') > (latestSeason ?? '') ? current : latest;
  });
}

export function listStudentVinculos(params: {
  courses: StudentVinculo[];
  histories: StoredGraduationHistory[];
}): StudentVinculoResponse[] {
  const { courses, histories } = params;

  // The parser is the source of truth for the vínculos. Without it, fall back
  // to the documents already synced so the page keeps working.
  if (courses.length === 0) {
    const seen = new Set<string>();
    const vinculos: StudentVinculoResponse[] = [];

    for (const history of histories) {
      const key = normalizeCourseName(history.curso);
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);

      const points = getHistoryPoints(history.coefficients);
      const latest = points.at(-1) ?? null;
      const isCampus = history.grade === 'sa' || history.grade === 'sbc';
      vinculos.push({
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

    return vinculos;
  }

  const vinculos: StudentVinculoResponse[] = [];

  for (const course of courses) {
    const history = pickHistoryForVinculo(course, histories);
    const points = history ? getHistoryPoints(history.coefficients) : [];

    vinculos.push({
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

  return vinculos;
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
