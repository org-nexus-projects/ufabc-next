import { Types } from 'mongoose';
import { z } from 'zod';

import { Component } from '@/models/Component.js';

export const componentArchiveSchema = z
  .object({
    viewurl: z.string().url(),
    fullname: z.string(),
    shortname: z.string().optional(),
    idnumber: z.string().optional(),
    id: z.number(),
    startdate: z.number().optional(),
  })
  .array();

export interface PopulatedComponent extends Omit<
  Component,
  'teoria' | 'pratica' | 'subject'
> {
  teoria: { _id: Types.ObjectId; name: string } | null;
  pratica: { _id: Types.ObjectId; name: string } | null;
  subject: { _id: Types.ObjectId; name: string } | null;
}

export const listComponentItemSchema = z.object({
  identifier: z.string().nullable(),
  codigo: z.string().nullable(),
  disciplina_id: z.number().nullable(),
  subject: z.string(),
  turma: z.string(),
  turno: z.enum(['diurno', 'noturno']),
  vagas: z.number(),
  requisicoes: z.number(),
  campus: z.enum(['sao bernardo', 'santo andre', 'sbc', 'sa']),
  teoria: z.string().nullable(),
  pratica: z.string().nullable(),
  teoriaId: z.string().nullable(),
  praticaId: z.string().nullable(),
  season: z.string(),
  groupURL: z.string().nullable(),
  uf_cod_turma: z.string(),
  subjectId: z.string(),
});

export const listComponentsSchema = z.array(listComponentItemSchema);

export type ListComponent = z.infer<typeof listComponentItemSchema>;

export const getComponentSchema = z.object({
  _id: z.string(),
  origin_key: z.string().nullable(),
  disciplina: z.string(),
  disciplina_id: z.number().nullable(),
  codigo: z.string().nullable(),
  turma: z.string(),
  turno: z.enum(['diurno', 'noturno']),
  vagas: z.number(),
  campus: z.enum(['sao bernardo', 'santo andre', 'sbc', 'sa']),
  season: z.string(),
  uf_cod_turma: z.string(),
  identifier: z.string().nullable(),
  metadata: z.any().nullable().optional(),
});

export const pendingGroupUrlQuerySchema = z.object({
  origin_key: z.string().optional(),
  season: z.string(),
});

export const pendingGroupUrlResponseSchema = z.union([
  z.object({
    data: z.any().array(),
  }),
  z.object({
    hasGroupUrl: z.boolean(),
  }),
]);
