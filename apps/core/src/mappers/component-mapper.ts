import type { Types } from 'mongoose';

import type { Component } from '@/models/Component.js';
import type { StudentCourse } from '@/models/Student.js';
import type {
  ComponentClassStatsRow,
  ComponentCourseStatsRow,
  ComponentOverviewStats,
  ComponentStatsListResult,
  ComponentSubjectStatsRow,
  ComponentUsageMetrics,
  LeanPopulatedComponent,
} from '@/repositories/components-repository.js';
import type {
  ComponentKick,
  ListComponent,
  StudentComponent,
} from '@/schemas/v2/components.js';

type LeanComponent = Component & { _id: Types.ObjectId };

export type KickStudent = {
  cp?: number | null;
  cr?: number | null;
  courseName: string;
  ik: number;
  isReserved: boolean;
  shift: StudentCourse['turno'];
  studentId: number;
};

export class ComponentMapper {
  toResponse(component: LeanComponent, metadata: unknown) {
    return {
      _id: component._id.toString(),
      campus: component.campus,
      codigo: component.codigo ?? null,
      disciplina: component.disciplina,
      disciplina_id: component.disciplina_id ?? null,
      identifier: component.identifier ?? null,
      metadata: metadata ?? null,
      origin_key: component.origin_key ?? null,
      season: component.season,
      turma: component.turma,
      turno: component.turno,
      uf_cod_turma: component.uf_cod_turma,
      vagas: component.vagas,
    };
  }

  toListResponse(components: LeanPopulatedComponent[]): ListComponent[] {
    const mappedComponents: ListComponent[] = [];

    for (const component of components) {
      mappedComponents.push({
        campus: component.campus,
        codigo: component.codigo ?? '',
        disciplina_id: component.disciplina_id ?? null,
        groupURL: component.groupURL ?? null,
        identifier: component.identifier ?? null,
        pratica: component.pratica?.name ?? null,
        praticaId: component.pratica?._id?.toString() ?? null,
        requisicoes: component.alunos_matriculados?.length ?? 0,
        season: component.season,
        subject: component.subject?.name ?? '',
        subjectId: component.subject?._id?.toString() ?? '',
        teoria: component.teoria?.name ?? null,
        teoriaId: component.teoria?._id?.toString() ?? null,
        turma: component.turma,
        turno: component.turno,
        uf_cod_turma: component.uf_cod_turma,
        vagas: component.vagas,
      });
    }

    return mappedComponents;
  }

  toStudentListResponse(
    components: LeanPopulatedComponent[]
  ): StudentComponent[] {
    const mappedComponents: StudentComponent[] = [];

    for (const component of components) {
      if (
        component.disciplina_id === null ||
        component.disciplina_id === undefined
      ) {
        continue;
      }

      mappedComponents.push({
        disciplina_id: component.disciplina_id,
        pratica: component.pratica?.name ?? null,
        praticaId: component.pratica?._id?.toString() ?? null,
        subjectId: component.subject?._id?.toString() ?? '',
        teoria: component.teoria?.name ?? null,
        teoriaId: component.teoria?._id?.toString() ?? null,
      });
    }

    return mappedComponents;
  }

  toPendingGroupUrlResponse(component: { groupURL?: string | null }) {
    return {
      hasGroupUrl: component.groupURL != null,
    };
  }

  toPendingGroupUrlListResponse(components: unknown[]) {
    return {
      data: components,
    };
  }

  toKickListResponse(students: KickStudent[]): ComponentKick[] {
    const kicks: ComponentKick[] = [];

    for (const student of students) {
      kicks.push({
        cp: student.cp ?? null,
        cr: student.cr ?? '-',
        curso: student.courseName,
        ik: student.ik,
        reserva: student.isReserved,
        studentId: student.studentId,
        turno: student.shift,
      });
    }

    return kicks;
  }

  toClassStatsResponse(
    result: ComponentStatsListResult<ComponentClassStatsRow>
  ) {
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

  toSubjectStatsResponse(
    result: ComponentStatsListResult<ComponentSubjectStatsRow>
  ) {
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

  toCourseStatsResponse(
    result: ComponentStatsListResult<ComponentCourseStatsRow>
  ) {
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

  toStatsOverviewResponse(overview: ComponentOverviewStats) {
    return { deficit: overview.deficit };
  }

  toStatsUsageResponse(
    metrics: ComponentUsageMetrics,
    usage: {
      comments: number;
      currentAlunos: number;
      enrollments: number;
      users: number;
    }
  ) {
    return {
      comments: usage.comments,
      currentAlunos: usage.currentAlunos,
      enrollments: usage.enrollments,
      subjects: metrics.subjects,
      teachers: metrics.teachers,
      totalAlunos: metrics.totalAlunos,
      users: usage.users,
    };
  }
}
