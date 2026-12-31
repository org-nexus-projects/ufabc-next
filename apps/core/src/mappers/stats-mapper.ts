import type {
  StatsClassRow,
  StatsCourseRow,
  StatsListResult,
  StatsOverviewData,
  StatsSubjectRow,
  StatsUsageData,
} from '@/repositories/stats-repository.js';

export class StatsMapper {
  toClassesResponse(result: StatsListResult<StatsClassRow>) {
    const data = [];
    for (const item of result.data) {
      data.push({
        deficit: item.deficit,
        disciplina: item.disciplina,
        ratio: item.ratio,
        requisicoes: item.requisicoes,
        turma: item.turma,
        turno: item.turno,
        vagas: item.vagas,
      });
    }

    return { data, total: result.total };
  }

  toSubjectsResponse(result: StatsListResult<StatsSubjectRow>) {
    const data = [];
    for (const item of result.data) {
      data.push({
        deficit: item.deficit,
        disciplina: item.disciplina,
        ratio: item.ratio,
        requisicoes: item.requisicoes,
        vagas: item.vagas,
      });
    }

    return { data, total: result.total };
  }

  toCoursesResponse(result: StatsListResult<StatsCourseRow>) {
    const data = [];
    for (const item of result.data) {
      data.push({
        _id: item._id,
        deficit: item.deficit,
        ratio: item.ratio,
        requisicoes: item.requisicoes,
        vagas: item.vagas,
      });
    }

    return { data, total: result.total };
  }

  toOverviewResponse(overview: StatsOverviewData) {
    return { deficit: overview.deficit };
  }

  toUsageResponse(usage: StatsUsageData) {
    return {
      comments: usage.comments,
      currentAlunos: usage.currentAlunos,
      enrollments: usage.enrollments,
      subjects: usage.subjects,
      teachers: usage.teachers,
      totalAlunos: usage.totalAlunos,
      users: usage.users,
    };
  }
}
