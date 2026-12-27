import { NextError } from './base-error.js';

export const UFABC_PARSER_ERROR_CODES = {
  STUDENT_NOT_FOUND: 'UFP0015',
  TEACHER_NOT_FOUND: 'UFP0031',
} as const;

type UfabcParserErrorOptions = {
  cause: unknown;
  parserCode: string | null;
  parserStatus: number | null;
  parserTitle: string | null;
};

export class UfabcParserError extends NextError {
  readonly parserCode: string | null;
  readonly parserStatus: number | null;
  readonly parserTitle: string | null;

  constructor(options: UfabcParserErrorOptions) {
    super(
      'UFABC Parser Request Failed',
      'NEX0018',
      502,
      'The academic data service could not complete the request',
      'Não foi possível consultar os dados acadêmicos. Tente novamente mais tarde.',
      null,
      { cause: options.cause }
    );
    this.name = 'UfabcParserError';
    this.message = `UFABC Parser request failed (status: ${options.parserStatus}, code: ${options.parserCode})`;
    this.parserCode = options.parserCode;
    this.parserStatus = options.parserStatus;
    this.parserTitle = options.parserTitle;
  }
}
