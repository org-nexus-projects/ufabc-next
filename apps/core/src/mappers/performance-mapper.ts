import type { HistoryCoefficients } from '@/models/History.js';
import type {
  CrDistributionRow,
  PerformanceGraduationHistoryRow,
} from '@/repositories/performance-repository.js';

export class PerformanceMapper {
  toCoefficientHistoryResponse(coefficients: HistoryCoefficients) {
    const data = [];

    for (const yearKey of Object.keys(coefficients)) {
      const year = Number.parseInt(yearKey, 10);
      const quads = coefficients[year];
      if (quads === undefined) {
        continue;
      }

      for (const quadKey of Object.keys(quads)) {
        const quad = Number.parseInt(quadKey, 10);
        const term = quads[quad as 1 | 2 | 3];
        if (term === undefined) {
          continue;
        }

        data.push({
          ...term,
          quad,
          season: `${yearKey}:${quadKey}`,
          year,
        });
      }
    }

    return data;
  }

  toCrDistributionResponse(rows: CrDistributionRow[]) {
    const data = [];

    for (const row of rows) {
      data.push({
        _id: row._id.toFixed(2),
        total: row.total,
      });
    }

    return data;
  }

  toGraduationHistoriesResponse(histories: PerformanceGraduationHistoryRow[]) {
    const docs = [];

    for (const history of histories) {
      docs.push({
        coefficients: history.coefficients ?? {},
        curso: history.curso,
        entryPeriod: history.entryPeriod ?? null,
        grade: history.grade,
        shift: history.shift ?? null,
      });
    }

    return { docs };
  }
}
