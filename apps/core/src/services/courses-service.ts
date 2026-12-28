import { currentQuad } from '@next/utils';

import { CourseMapper } from '@/mappers/course-mapper.js';
import { StudentsRepository } from '@/repositories/students-repository.js';
import type { AppContext } from '@/utils/context.js';

import { BaseService } from './base-service.js';

export class CoursesService extends BaseService {
  private readonly courseMapper: CourseMapper;
  private readonly studentsRepository: StudentsRepository;

  constructor(context: AppContext) {
    super(context);
    this.courseMapper = new CourseMapper();
    this.studentsRepository = new StudentsRepository(context);
  }

  async listCourses() {
    const season = currentQuad();
    const courseGroups =
      await this.studentsRepository.findCourseGroupsBySeason(season);

    const courses: Array<{
      name: string;
      courseId: number | undefined;
    }> = [];
    for (const group of courseGroups) {
      const validIds: number[] = [];
      for (const id of group.ids) {
        if (id !== null && id !== undefined && id !== '') {
          validIds.push(Number(id));
        }
      }

      courses.push({
        name: group._id,
        courseId: this.findMostFrequentId(validIds),
      });
    }

    return this.courseMapper.toListResponse(courses);
  }

  private findMostFrequentId(ids: number[]) {
    const frequencies = new Map<number, number>();
    for (const id of ids) {
      const count = frequencies.get(id) ?? 0;
      frequencies.set(id, count + 1);
    }

    let mode: number | undefined;
    let maxFrequency = 0;
    for (const [id, frequency] of frequencies) {
      if (
        frequency > maxFrequency ||
        (frequency === maxFrequency && mode !== undefined && id < mode)
      ) {
        mode = id;
        maxFrequency = frequency;
      }
    }

    return mode;
  }
}
