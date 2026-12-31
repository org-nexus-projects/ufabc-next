import type { HistoryTermCoefficients } from '@/domains/coefficients-domain.js';
import type { HistoryCoefficients } from '@/models/History.js';
import type {
  CoefficientDistributionRow,
  GraduationHistoryRow,
} from '@/repositories/histories-repository.js';

export class HistoryMapper {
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

  toComputedCoefficientHistoryResponse(
    coefficients: Record<string, HistoryTermCoefficients>
  ) {
    const data = [];

    for (const season of Object.keys(coefficients)) {
      const term = coefficients[season];
      const [year, quad] = season.split(':');

      data.push({
        accumulated_credits: term.accumulatedCredits,
        ca_acumulado: term.caAccumulated,
        ca_quad: term.caTerm,
        cp_acumulado: term.cpAccumulated,
        cr_acumulado: term.crAccumulated,
        cr_quad: term.crTerm,
        percentage_approved: term.approvedPercentage,
        period_credits: term.periodCredits,
        quad: Number.parseInt(quad, 10),
        season,
        year: Number.parseInt(year, 10),
      });
    }

    return data;
  }

  toDistributionResponse(rows: CoefficientDistributionRow[]) {
    const data = [];

    for (const row of rows) {
      data.push({
        _id: row._id.toFixed(2),
        total: row.total,
      });
    }

    return data;
  }

  toGraduationHistoriesResponse(histories: GraduationHistoryRow[]) {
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
