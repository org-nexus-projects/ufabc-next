export const TRACING_DIRECTION = {
  INCOMING: 'incoming',
  OUTGOING: 'outgoing',
} as const;

export const TRACING_MESSAGES = {
  INCOMING_REQUEST: 'INCOMING REQUEST',
  INCOMING_RESPONSE: 'INCOMING RESPONSE',
  INCOMING_RESPONSE_WITH_4XX_STATUS: 'INCOMING RESPONSE WITH 4XX STATUS',
  INCOMING_RESPONSE_WITH_5XX_STATUS: 'INCOMING RESPONSE WITH 5XX STATUS',
  OUTGOING_REQUEST: 'OUTGOING REQUEST',
  OUTGOING_REQUEST_FAILED: 'OUTGOING REQUEST FAILED',
  OUTGOING_RESPONSE: 'OUTGOING RESPONSE',
  OUTGOING_RESPONSE_WITH_4XX_STATUS: 'OUTGOING RESPONSE WITH 4XX STATUS',
  OUTGOING_RESPONSE_WITH_5XX_STATUS: 'OUTGOING RESPONSE WITH 5XX STATUS',
} as const;

export const JOB_NAMES = {
  COMPONENTS_ARCHIVES_PROCESSING: 'components_archives_processing',
  COMPONENTS_ARCHIVES_PROCESSING_PDF: 'components_archives_processing_pdf',
  COMPONENTS_ARCHIVES_PROCESSING_SUMMARY:
    'components_archives_processing_summary',
  ARCHIVE_EXTRACTION: 'archive_extraction',
  CMCC_PLAN: 'cmcc_plan',
  CMCC_PLANS_SCHEDULE: 'cmcc_plans_schedule',
  COMPONENTS_PROCESSING: 'components_processing',
  HELP_REQUEST: 'notion_insert',
  PROCESS_COMPONENTS_ENROLLMENTS: 'process_components_enrollments',
  PROCESS_SETTLED_ENROLLMENTS: 'process_settled_enrollments',
  SEND_EMAIL: 'send_email',
  STUDENT_SYNC_PROCESSING: 'student_sync_processing',
  TEACHER_COMMENT_CREATED: 'teacher_comment_created',
  TEACHER_CREATED: 'teacher_created',
  TEACHER_SUMMARY: 'teacher_summary',
  UFABC_PARSER_WEBHOOK_PROCESSING: 'ufabc_parser_webhook_processing',
  UPDATE_COMPONENT_ENROLLMENTS: 'update_component_enrollments',
} as const;

export const REQUESTERS = ['ufabc-next', 'ufabc-cronos'] as const;
export const REDIRECT_TARGETS = ['web', 'web-local'] as const;
export const GOOGLE_LINK_TOKEN_TTL_SECONDS = 60 * 60;
export const CONFIRMATION_TOKEN_TTL_SECONDS = 60 * 60;
export const SESSION_TOKEN_TTL = '7d';
export const SESSION_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;
export const STUDENT_SESSION_TOKEN_TTL_SECONDS = 30 * 60;
export const STUDENT_SESSION_SCOPE = 'student';
export const STUDENT_SESSION_AUDIENCE = 'ufabc-next-student';
export const STUDENT_SESSION_CACHE_TTL = '20 minutes';
export const INVALID_STUDENT_SESSION_CACHE_TTL = '60 seconds';
export const COMPONENT_OFFERS_CACHE_TTL = '5 minutes';
export const BACKOFFICE_TOKEN_TTL_SECONDS = 2 * 60 * 60;

export const TRUSTED_PROXIES = ['loopback', 'uniquelocal'];
export const HTTP_REDIS_KEY_PREFIX = 'http';
export const MAX_LOG_SIZE = 600 * 1024;
export const ARCHIVE_RECHECK_TTL_MS = 6 * 60 * 60 * 1000;
export const PDF_VALIDATION_CONCURRENCY = 2;

export const BYTES_PER_MB = 1024 * 1024;
export const MAX_HELP_IMAGE_BYTES = 5 * BYTES_PER_MB;
export const MAX_ARCHIVE_BYTES = 200 * BYTES_PER_MB;
export const DOWNLOAD_TIMEOUT_MS = 60_000;
export const MAX_CMCC_PLAN_BYTES = 20 * BYTES_PER_MB;
export const NANOSECONDS_PER_MS = 1_000_000;

/**
 * S3 rejects aws-chunked uploads whose non-final chunks are smaller than
 * 8 KiB. Streams emit network-sized chunks, so the SDK buffers them to this
 * size before signing each chunk.
 */
export const S3_UPLOAD_STREAM_BUFFER_BYTES = 65_536;
export const SNAPSHOT_URL_TTL_SECONDS = 7 * 24 * 60 * 60;
export const TEACHER_CACHE_MAX_SIZE = 500;

/**
 * A fuzzy name match may differ by at most this many characters (typos only).
 * Higher values merged different people, e.g. "rafaela valero da silva" into
 * "marcela ribeiro da silva".
 */
export const TEACHER_FUZZY_MATCH_MAX_DISTANCE = 2;

/** Connectors that vary between spellings of the same name and are ignored when comparing. */
export const TEACHER_NAME_PARTICLES = ['de', 'da', 'do', 'dos', 'das', 'e'];

/**
 * Values ufabc-parser sends in place of a real teacher name when none is
 * assigned yet. These must never be matched or created as a teacher.
 */
export const NO_TEACHER_SENTINELS = ['0', 'a definir docente'];

export const PARSER_WEBHOOK_EVENTS = {
  CLASS_SETTLED: 'class.settled',
  COMPONENT_CREATED: 'component.created',
  COMPONENT_ENROLLMENTS_UPDATED: 'component.enrollments_updated',
  COMPONENT_UPDATED: 'component.updated',
  STUDENT_FAILED: 'student.failed',
  STUDENT_SYNCED: 'student.synced',
  TEACHER_CREATED: 'teacher.created',
} as const;

export const PARSER_WEBHOOK_SUPPORTED_EVENTS = [
  PARSER_WEBHOOK_EVENTS.STUDENT_SYNCED,
  PARSER_WEBHOOK_EVENTS.STUDENT_FAILED,
  PARSER_WEBHOOK_EVENTS.COMPONENT_CREATED,
  PARSER_WEBHOOK_EVENTS.COMPONENT_UPDATED,
  PARSER_WEBHOOK_EVENTS.COMPONENT_ENROLLMENTS_UPDATED,
  PARSER_WEBHOOK_EVENTS.TEACHER_CREATED,
  PARSER_WEBHOOK_EVENTS.CLASS_SETTLED,
] as const;

export const PERMISSIONS = {
  ADMIN: 'admin',
  ANNOUNCEMENTS: 'announcements',
  ANNOUNCEMENTS_BCC: 'announcements-bcc',
  ARCHIVES: 'archives',
} as const;

export const ARCHIVE_READERS = [PERMISSIONS.ADMIN, PERMISSIONS.ARCHIVES];

export const ARCHIVE_DOWNLOAD_TTL_SECONDS = 300;

export const SHIFT_BY_TURNO: Record<string, 'morning' | 'night'> = {
  diurno: 'morning',
  noturno: 'night',
};

/** Values SIGAA sends in place of the classroom code when there is no class. */
export const MISSING_CLASSROOM_CODES = new Set(['', '-', '--']);

export const CAMPUS_BY_CLASSROOM_SUFFIX = new Map([
  // Santo André plus an extra class letter, e.g. "NAMCTD018-18SAA"
  ['AA', 'sa'],
  ['SA', 'sa'],
  ['SB', 'sbc'],
]);

export const PENDING_ACCOUNT_TTL_MS = 60 * 60 * 1000;

export const UFABC_EMAIL_DOMAINS = ['aluno.ufabc.edu.br', 'ufabc.edu.br'];

export const LEGACY_KICK_ORDER_SEASONS = [
  '2020:2',
  '2020:3',
  '2021:1',
  '2021:2',
  '2021:3',
  '2022:1',
  '2022:2',
  '2022:3',
  '2023:1',
  '2023:2',
  '2023:3',
  '2024:1',
  '2024:2',
  '2024:3',
  '2025:1',
];

export const INTERDISCIPLINARY_COURSE_NAMES = [
  'Bacharelado em Ciência e Tecnologia',
  'Bacharelado em Ciências e Humanidades',
];

export const GRADED_CONCEPTS = ['A', 'B', 'C', 'D', 'O', 'F'];

// accent-insensitive character classes used to build disciplina-name regexes
export const ACCENT_MAP: Record<string, string> = {
  a: '[aáàâãAÁÀÂÃ]',
  c: '[cçCÇ]',
  e: '[eéêEÉÊ]',
  i: '[iíIÍ]',
  o: '[oóôõOÓÔÕ]',
  u: '[uúüUÚÜ]',
};

export const REGEX_SPECIAL_CHARS = /[.*+?^${}()|[\]\\]/u;

// e.g. "MCTA001-24"
export const DISCIPLINE_CODE_PATTERN = /[A-Z]{2,}\d{3,}(?:-\d+)?/u;

export const BOARD_COOKIE_MAX_AGE_SECONDS = 3600;

export const ARCHIVE_MAX_FAILURE_EVENTS = 5;

export const SUMMARY_COMMENT_THRESHOLD = 5;
export const SUMMARY_MAX_COMMENTS = 50;
export const SUMMARY_MAX_COMMENT_CHARS = 500;
export const ARCHIVE_PRESIGNED_URL_TTL_SECONDS = 15 * 60;
