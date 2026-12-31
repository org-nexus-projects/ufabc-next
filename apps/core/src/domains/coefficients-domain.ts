import { normalizeText } from '@/utils/normalize-text.js';

export type CoefficientComponent = {
  category: 'free' | 'limited' | 'mandatory';
  credits: number;
  grade: string | null;
  name: string;
  period: string;
  status: string;
  year: string;
};

export type CourseRequirements = {
  freeCredits: number;
  limitedCredits: number;
  mandatoryCredits: number;
};

export type TermCoefficients = {
  ca: number;
  cp: number | null;
  cr: number;
};

const GRADE_POINTS = new Map([
  ['A', 4],
  ['B', 3],
  ['C', 2],
  ['D', 1],
  ['F', 0],
  ['O', 0],
]);

const APPROVED_STATUSES = new Set([
  'APR',
  'APRN',
  'CUMP',
  'DISP',
  'INCORP',
  'TRANS',
]);

/**
 * CR, CA and CP as defined by Resolução ConsEPE nº 147/2013.
 */
export class CoefficientsDomain {
  /**
   * Coefficients the student had when each season started, so a season only
   * counts what was taken before it. A season with no earlier grade is omitted.
   */
  calculateBySeason(
    components: CoefficientComponent[],
    requirements: CourseRequirements
  ): Record<string, TermCoefficients> {
    const seasons = new Set<string>();
    for (const component of components) {
      seasons.add(this.getSeason(component));
    }

    const coefficientsBySeason: Record<string, TermCoefficients> = {};
    for (const season of seasons) {
      const previousComponents = [];
      for (const component of components) {
        if (this.getSeason(component) < season) {
          previousComponents.push(component);
        }
      }

      const coefficients = this.calculate(previousComponents, requirements);
      if (coefficients) {
        coefficientsBySeason[season] = coefficients;
      }
    }

    return coefficientsBySeason;
  }

  calculate(
    components: CoefficientComponent[],
    requirements: CourseRequirements
  ): TermCoefficients | null {
    const bestByName = new Map<string, { credits: number; points: number }>();
    let totalCredits = 0;
    let totalPoints = 0;

    for (const component of components) {
      const points = GRADE_POINTS.get(component.grade ?? '');
      if (points === undefined) {
        continue;
      }

      totalCredits += component.credits;
      totalPoints += component.credits * points;

      const name = normalizeText(component.name);
      const best = bestByName.get(name);
      if (!best || points > best.points) {
        bestByName.set(name, { credits: component.credits, points });
      }
    }

    let bestCredits = 0;
    let bestPoints = 0;
    for (const best of bestByName.values()) {
      bestCredits += best.credits;
      bestPoints += best.credits * best.points;
    }

    if (totalCredits === 0 || bestCredits === 0) {
      return null;
    }

    return {
      ca: bestPoints / bestCredits,
      cp: this.calculateProgression(components, requirements),
      cr: totalPoints / totalCredits,
    };
  }

  private calculateProgression(
    components: CoefficientComponent[],
    requirements: CourseRequirements
  ): number | null {
    const { freeCredits, limitedCredits, mandatoryCredits } = requirements;
    const requiredCredits = freeCredits + limitedCredits + mandatoryCredits;
    if (requiredCredits <= 0) {
      return null;
    }

    const approvedCredits = { free: 0, limited: 0, mandatory: 0 };
    const approvedNames = new Set<string>();
    for (const component of components) {
      const name = normalizeText(component.name);
      if (
        !APPROVED_STATUSES.has(component.status) ||
        approvedNames.has(name)
      ) {
        continue;
      }

      approvedNames.add(name);
      approvedCredits[component.category] += component.credits;
    }

    // Extra limited credits count as free ones, but never the other way around.
    const electiveCredits = Math.min(
      limitedCredits + freeCredits,
      approvedCredits.limited + Math.min(approvedCredits.free, freeCredits)
    );

    return (approvedCredits.mandatory + electiveCredits) / requiredCredits;
  }

  private getSeason(component: CoefficientComponent) {
    return `${component.year}:${component.period}`;
  }
}
