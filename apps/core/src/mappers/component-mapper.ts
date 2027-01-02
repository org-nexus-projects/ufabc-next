import type { Types } from 'mongoose';

import type { UfabcParserComponent } from '@/connectors/ufabc-parser.js';
import type { Component } from '@/models/Component.js';
import type { StudentCourse } from '@/models/Student.js';
import type { LeanPopulatedComponent } from '@/repositories/components-repository.js';
import type {
  ComponentGroupUrl,
  ComponentKick,
  ComponentOffer,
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

  toOfferListResponse(components: UfabcParserComponent[]): ComponentOffer[] {
    const offers: ComponentOffer[] = [];

    for (const component of components) {
      offers.push({
        alternateUfabcComponentId: component.alternateUfabcComponentId,
        campus: component.campus,
        componentClass: component.componentClass,
        componentKey: component.componentKey,
        courses: component.courses,
        credits: component.credits,
        freshmanVacancies: component.freshmanVacancies,
        highDemand: component.highDemand,
        name: component.name,
        season: component.season,
        shift: component.shift,
        subjectKey: component.subjectKey,
        teachers: component.teachers,
        timetable: component.timetable,
        tpi: component.tpi,
        ufClassroomCode: component.ufClassroomCode,
        ufComponentCode: component.ufComponentCode,
        ufComponentId: component.ufComponentId,
        vacancies: component.vacancies,
        veteranVacancies: component.veteranVacancies,
      });
    }

    return offers;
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

  toGroupUrlListResponse(
    components: Array<{
      groupURL?: string | null;
      uf_cod_turma?: string | null;
    }>
  ): ComponentGroupUrl[] {
    const groupUrls: ComponentGroupUrl[] = [];

    for (const component of components) {
      if (
        typeof component.uf_cod_turma !== 'string' ||
        typeof component.groupURL !== 'string' ||
        component.groupURL.length === 0
      ) {
        continue;
      }

      groupUrls.push({
        groupURL: component.groupURL,
        uf_cod_turma: component.uf_cod_turma,
      });
    }

    return groupUrls;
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
}
