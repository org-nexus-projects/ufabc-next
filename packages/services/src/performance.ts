import { api } from './api';

type QuadInformation = {
  accumulated_credits: number;
  ca_acumulado: number;
  ca_quad: number;
  cp_acumulado?: number | null;
  cr_acumulado: number;
  cr_quad: number;
  percentage_approved: number;
  period_credits: number;
  quad: number;
  season: string;
  year: number;
};

type TermCoefficients = {
  accumulated_credits: number;
  ca_acumulado: number;
  ca_quad: number;
  cp_acumulado?: number | null;
  cr_acumulado: number;
  cr_quad: number;
  percentage_approved: number;
  period_credits: number;
};

export type CoefficientDistributionType = 'cr' | 'ca' | 'cp';

type CoefficientDistributionData = {
  total: number;
  _id: string;
};

type Quads = 1 | 2 | 3;

type CoefficientsByYear = {
  [year: string]: Record<Quads, TermCoefficients>;
};

export type CourseInformation = {
  coefficients: CoefficientsByYear;
  curso: string;
  entryPeriod?: string | null;
  grade: string;
  shift?: string | null;
};

type HistoriesGraduations = {
  docs: CourseInformation[];
};

export const Performance = {
  getCrHistory: async () => {
    const { data } = await api.get<QuadInformation[]>(
      '/v2/histories/coefficients'
    );
    return data;
  },
  getDistribution: async (type: CoefficientDistributionType) => {
    const { data } = await api.get<CoefficientDistributionData[]>(
      '/v2/histories/distribution',
      { params: { type } }
    );
    return data;
  },
  getHistoriesGraduations: async () => {
    const { data } = await api.get<HistoriesGraduations>(
      '/v2/histories/graduations'
    );
    return data;
  },
};
