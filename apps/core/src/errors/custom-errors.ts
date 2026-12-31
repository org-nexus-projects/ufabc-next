import type { Types } from 'mongoose';

import { NextError } from './base-error.js';

export class EmailVerificationFailed extends NextError {
  constructor(
    description = 'Unable to verify user email',
    translatedDescription = 'Não foi possível verificar o e-mail do usuário'
  ) {
    super(
      'Email Verification Failed',
      'NEX0001',
      400,
      description,
      translatedDescription
    );
  }
}

export class UserWithoutRA extends NextError {
  constructor() {
    super(
      'User Without RA',
      'NEX0002',
      403,
      'User does not have an RA registered',
      'Usuário não possui um RA cadastrado'
    );
  }
}

export class ArchiveParseFailed extends NextError {
  constructor(description: string) {
    super(
      'Archive Parse Failed',
      'NEX0003',
      400,
      description,
      'Não foi possível processar o arquivo enviado'
    );
  }
}

export class ArchiveNotFound extends NextError {
  constructor() {
    super(
      'Archive Not Found',
      'NEX0004',
      404,
      'Archive not found or not yet stored',
      'Arquivo não encontrado ou ainda não armazenado'
    );
  }
}

export class ArchiveFileEmpty extends NextError {
  constructor() {
    super(
      'Archive File Empty',
      'NEX0005',
      500,
      'Empty file on S3',
      'O arquivo enviado está vazio'
    );
  }
}

export class DuplicateComment extends NextError {
  constructor(enrollment: Types.ObjectId) {
    super(
      'Duplicate Comment',
      'NEX0006',
      409,
      'User already has a comment on this enrollment',
      'Você já possui um comentário neste vínculo',
      { enrollment }
    );
  }
}

export class DuplicateReaction extends NextError {
  constructor(comment: Types.ObjectId, user: Types.ObjectId, kind: string) {
    super(
      'Duplicate Reaction',
      'NEX0007',
      409,
      'User already reacted to this comment with this reaction kind',
      'Você não pode reagir duas vezes iguais ao mesmo comentário',
      { comment, user, kind }
    );
  }
}

export class RecommendationNotAllowed extends NextError {
  constructor(comment: Types.ObjectId, user: Types.ObjectId) {
    super(
      'Recommendation Not Allowed',
      'NEX0008',
      403,
      'User cannot recommend a comment for a teacher they have not taken',
      'Você não pode recomendar este comentário, pois não fez nenhuma matéria com este professor',
      { comment, user }
    );
  }
}

export class TeacherSummaryNotFound extends NextError {
  constructor(teacherId: string) {
    super(
      'Teacher Summary Not Found',
      'NEX0009',
      404,
      'No summary available for this teacher',
      'Nenhum resumo disponível para esse professor',
      { teacherId }
    );
  }
}

export class BoardUnauthorized extends NextError {
  constructor() {
    super(
      'Board Unauthorized',
      'NEX0010',
      401,
      'Missing or invalid board token',
      'Token de acesso ao painel ausente ou inválido'
    );
  }
}

export class BoardForbidden extends NextError {
  constructor(userId: string) {
    super(
      'Board Forbidden',
      'NEX0011',
      403,
      'User is not allowed to access the board',
      'Você não tem permissão para acessar o painel',
      { userId }
    );
  }
}

export class InvalidWebhookApiKey extends NextError {
  constructor() {
    super(
      'Invalid Webhook API Key',
      'NEX0012',
      401,
      'Invalid or missing webhook API key',
      'Chave de API do webhook inválida ou ausente'
    );
  }
}

export class InvalidInternalToken extends NextError {
  constructor() {
    super(
      'Invalid Internal Token',
      'NEX0013',
      401,
      'Invalid or missing x-internal-token header',
      'Token interno inválido ou ausente'
    );
  }
}

export class ComponentPlanNotFound extends NextError {
  constructor() {
    super(
      'Component Plan Not Found',
      'NEX0014',
      404,
      'No extracted plan available for this component',
      'Nenhum plano de ensino extraído para esta disciplina'
    );
  }
}

export class ComponentNotFound extends NextError {
  constructor(externalKey: string) {
    super(
      'Component Not Found',
      'NEX0015',
      404,
      'No component found for this external key',
      'Disciplina não encontrada',
      { externalKey }
    );
  }
}

export class ArchiveDownloadFailed extends NextError {
  constructor() {
    super(
      'Archive Download Failed',
      'NEX0016',
      502,
      'Unable to download the archive from Moodle',
      'Não foi possível baixar o arquivo do Moodle'
    );
  }
}

export class ArchiveFileTooLarge extends NextError {
  constructor(maxBytes: number) {
    super(
      'Archive File Too Large',
      'NEX0017',
      413,
      `Archive exceeds the ${maxBytes} byte limit`,
      'O arquivo excede o tamanho máximo permitido'
    );
  }
}

export class ProcessSingletonNotRegistered extends NextError {
  constructor(name: string) {
    super(
      'Process Singleton Not Registered',
      'NEX0019',
      500,
      'A process singleton was used before it was registered',
      'Serviço temporariamente indisponível',
      { name }
    );
  }
}

export class ExternalServiceFailed extends NextError {
  constructor() {
    super(
      'External Service Failed',
      'NEX0018',
      424,
      'Um serviço externo falhou. Tente novamente mais tarde.',
      'Um serviço externo falhou. Tente novamente mais tarde.'
    );
  }
}

export class UnexpectedError extends NextError {
  constructor() {
    super(
      'Internal Server Error',
      'NEX0024',
      500,
      'Algo de errado aconteceu. Tente novamente mais tarde.',
      'Algo de errado aconteceu. Tente novamente mais tarde.'
    );
  }
}

export class StudentNotFound extends NextError {
  constructor() {
    super(
      'Student Not Found',
      'NEX0022',
      400,
      'O RA digitado não existe.',
      'O RA digitado não existe.'
    );
  }
}

export class StudentHasUfabcContract extends NextError {
  constructor() {
    super(
      'Student Has UFABC Contract',
      'NEX0023',
      403,
      'O aluno não pode ter contrato com a UFABC.',
      'O aluno não pode ter contrato com a UFABC.'
    );
  }
}

export class UserNotFound extends NextError {
  constructor() {
    super(
      'User Not Found',
      'NEX0020',
      404,
      'The signed-in user no longer exists',
      'Sua sessão expirou. Entre novamente com o Google'
    );
  }
}

export class UserAlreadyConfirmed extends NextError {
  constructor() {
    super(
      'User Already Confirmed',
      'NEX0021',
      409,
      'A confirmed user cannot change their RA',
      'Sua conta já está confirmada'
    );
  }
}

export class StudentAlreadyRegistered extends NextError {
  constructor() {
    super(
      'Student Already Registered',
      'NEX0025',
      409,
      'This RA already belongs to another user',
      'Este RA já possui uma conta. Use a opção de recuperar conta'
    );
  }
}

export class InvalidConfirmationToken extends NextError {
  constructor() {
    super(
      'Invalid Confirmation Token',
      'NEX0026',
      400,
      'Invalid or expired confirmation token',
      'Token de confirmação inválido ou expirado'
    );
  }
}

export class InvalidAccountToken extends NextError {
  constructor() {
    super(
      'Invalid Account Token',
      'NEX0029',
      400,
      'Invalid or expired account token',
      'Token de conta inválido ou expirado'
    );
  }
}

export class Unauthenticated extends NextError {
  constructor() {
    super(
      'Unauthenticated',
      'NEX0027',
      401,
      'You must be authenticated to access this route',
      'Você precisa estar autenticado para acessar esta rota'
    );
  }
}

export class Forbidden extends NextError {
  constructor() {
    super(
      'Forbidden',
      'NEX0028',
      403,
      'You are not authorized to access this resource.',
      'Você não tem permissão para acessar este recurso'
    );
  }
}

export class EnrollmentNotFound extends NextError {
  constructor() {
    super(
      'Enrollment Not Found',
      'NEX0030',
      404,
      'Enrollment not found',
      'Matrícula não encontrada'
    );
  }
}

export class InvalidEnrollment extends NextError {
  constructor() {
    super(
      'Invalid Enrollment',
      'NEX0031',
      400,
      'Malformed enrollment, cannot comment',
      'Matrícula inválida para comentário'
    );
  }
}

export class CommentNotFound extends NextError {
  constructor() {
    super(
      'Comment Not Found',
      'NEX0032',
      404,
      'Comment not found',
      'Comentário não encontrado'
    );
  }
}

export class ReactionNotFound extends NextError {
  constructor() {
    super(
      'Reaction Not Found',
      'NEX0033',
      404,
      'Reaction not found',
      'Reação não encontrada'
    );
  }
}

export class SubjectNotFound extends NextError {
  constructor() {
    super(
      'Subject Not Found',
      'NEX0034',
      404,
      'Subject not found',
      'Disciplina não encontrada'
    );
  }
}

export class TeacherNotFound extends NextError {
  constructor() {
    super(
      'Teacher Not Found',
      'NEX0035',
      404,
      'Teacher not found',
      'Professor não encontrado'
    );
  }
}

export class InvalidHelpForm extends NextError {
  constructor() {
    super(
      'Invalid Help Form',
      'NEX0036',
      400,
      'Invalid help form. Check the fields and image.',
      'Formulário inválido. Confira os campos e a imagem.'
    );
  }
}

export class InvalidStudentSession extends NextError {
  constructor() {
    super(
      'Invalid Student Session',
      'NEX0037',
      401,
      'The UFABC session is invalid or expired',
      'A sessão da UFABC é inválida ou expirou'
    );
  }
}

export class StudentRecordNotFound extends NextError {
  constructor() {
    super(
      'Student Record Not Found',
      'NEX0038',
      404,
      'Could not find student',
      'Não foi possível encontrar os dados do aluno'
    );
  }
}

export class InvalidWhatsappToken extends NextError {
  constructor() {
    super(
      'Invalid WhatsApp Token',
      'NEX0039',
      401,
      'Invalid or expired WhatsApp token',
      'Token do WhatsApp inválido ou expirado'
    );
  }
}

export class InvalidClassroomCode extends NextError {
  constructor(classroomCode: string) {
    super(
      'Invalid Classroom Code',
      'NEX0040',
      422,
      'Classroom code does not end with a known campus',
      'Código de turma com campus desconhecido',
      { classroomCode }
    );
  }
}
