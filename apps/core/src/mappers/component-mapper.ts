import type { Types } from 'mongoose';

import type { Component } from '@/models/Component.js';
import type { StudentCourse } from '@/models/Student.js';
import type { LeanPopulatedComponent } from '@/repositories/components-repository.js';
import type { ComponentKick, ListComponent } from '@/schemas/v2/components.js';

type LeanComponent = Component & { _id: Types.ObjectId };

export type KickStudent = {
  studentId: number;
  cp?: number | null;
  ik: number;
  reserva: boolean;
  turno: StudentCourse['turno'];
  curso: string;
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

  toKickListResponse(students: KickStudent[]): ComponentKick[] {
    const kicks: ComponentKick[] = [];

    for (const student of students) {
      kicks.push({
        studentId: student.studentId,
        cr: '-',
        cp: student.cp ?? null,
        ik: student.ik,
        reserva: student.reserva,
        turno: student.turno,
        curso: student.curso,
      });
    }

    return kicks;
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
}
