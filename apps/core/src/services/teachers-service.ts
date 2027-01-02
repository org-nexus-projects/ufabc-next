import { Types } from 'mongoose';

import { ReviewStatsDomain } from '@/domains/review-stats-domain.js';
import { TeacherNotFound } from '@/errors/custom-errors.js';
import { TeacherMapper } from '@/mappers/teacher-mapper.js';
import type { TeacherDocument } from '@/models/Teacher.js';
import { TeachersRepository } from '@/repositories/teachers-repository.js';
import type { AppContext } from '@/utils/context.js';
import { normalizeName } from '@/utils/teacher-matching.js';

import { BaseService } from './base-service.js';

type IncomingTeacher = {
  name: string;
  siape?: string;
  teacherKey: string;
};

function getAliasValues(name: string) {
  return [normalizeName(name), name.toLowerCase()];
}

function hasSiapeConflict(
  existingSiape?: string | null,
  incomingSiape?: string | null
) {
  if (existingSiape == null || existingSiape === '') {
    return false;
  }
  if (incomingSiape == null || incomingSiape === '') {
    return false;
  }
  return existingSiape !== incomingSiape;
}

function throwLinkConflict(kind: string, teacherKey: string): never {
  throw new Error(
    `Teacher link conflict (${kind}) for teacherKey ${teacherKey}`
  );
}

export class TeachersService extends BaseService {
  private readonly reviewStatsDomain: ReviewStatsDomain;
  private readonly teacherMapper: TeacherMapper;
  private readonly teachersRepository: TeachersRepository;

  constructor(context: AppContext) {
    super(context);
    this.reviewStatsDomain = new ReviewStatsDomain();
    this.teacherMapper = new TeacherMapper();
    this.teachersRepository = new TeachersRepository(context);
  }

  async search(q: string) {
    const result = await this.teachersRepository.search(q);
    return this.teacherMapper.toSearchResponse(result);
  }

  async findReviews(teacherId: string) {
    const teacher = await this.teachersRepository.findById(teacherId);

    if (teacher === null) {
      throw new TeacherNotFound();
    }

    const stats = await this.teachersRepository.findReviewsByTeacher(
      new Types.ObjectId(teacherId)
    );
    this.reviewStatsDomain.addCrMedio(stats);
    const general = this.reviewStatsDomain.buildGeneral(stats);

    return this.teacherMapper.toReviewsResponse(teacher, general, stats);
  }

  async handleTeacherCreated({ name, siape, teacherKey }: IncomingTeacher) {
    const teacherByExternalKey =
      await this.teachersRepository.findByExternalKey(teacherKey);
    if (teacherByExternalKey) {
      this.logger.info({ teacherKey }, 'Updating teacher by externalKey');
      const updated = await this.teachersRepository.updateTeacher(
        teacherByExternalKey._id,
        {
          addAliases: getAliasValues(name),
          name,
          siape,
        }
      );
      return { teacher: updated ?? teacherByExternalKey };
    }

    if (siape !== undefined) {
      const teacherBySiape = await this.teachersRepository.findBySiape(siape);
      if (teacherBySiape) {
        this.logger.info({ teacherKey }, 'Linking teacher by siape');
        const linked = await this.linkTeacher(teacherBySiape, {
          name,
          siape,
          teacherKey,
        });
        return { teacher: linked };
      }
    }

    const normalizedName = normalizeName(name);
    const nameMatches =
      await this.findUnlinkedTeachersMatchingName(normalizedName);

    if (nameMatches.length > 1) {
      throwLinkConflict('duplicate name', teacherKey);
    }

    if (nameMatches.length === 1) {
      const [matchedTeacher] = nameMatches;
      if (hasSiapeConflict(matchedTeacher.siape, siape)) {
        throwLinkConflict('siape', teacherKey);
      }

      this.logger.info({ teacherKey }, 'Linking teacher by normalized name');
      const linked = await this.linkTeacher(matchedTeacher, {
        name,
        siape,
        teacherKey,
      });
      return { teacher: linked };
    }

    this.logger.info({ teacherKey }, 'Creating new teacher');
    const newTeacher = await this.teachersRepository.createTeacher({
      externalKey: teacherKey,
      name,
      siape,
    });
    return { teacher: newTeacher };
  }

  private async findUnlinkedTeachersMatchingName(
    normalizedName: string
  ): Promise<TeacherDocument[]> {
    const unlinkedTeachers =
      await this.teachersRepository.findUnlinkedTeachers();
    const matches: TeacherDocument[] = [];

    for (const candidate of unlinkedTeachers) {
      if (normalizeName(candidate.name) === normalizedName) {
        matches.push(candidate);
        continue;
      }

      for (const candidateAlias of candidate.alias) {
        if (candidateAlias === normalizedName) {
          matches.push(candidate);
          break;
        }
      }
    }

    return matches;
  }

  private async linkTeacher(teacher: TeacherDocument, data: IncomingTeacher) {
    if (teacher.externalKey != null) {
      throwLinkConflict('externalKey', data.teacherKey);
    }

    const linked = await this.teachersRepository.updateTeacher(teacher._id, {
      addAliases: getAliasValues(data.name),
      externalKey: data.teacherKey,
      name: data.name,
      siape: data.siape,
    });
    return linked ?? teacher;
  }
}
