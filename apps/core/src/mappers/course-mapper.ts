export class CourseMapper {
  toResponse(name: string, courseId: number | undefined) {
    return {
      curso_id: courseId ?? null,
      name,
    };
  }

  toListResponse(
    courses: Array<{ name: string; courseId: number | undefined }>
  ) {
    const data = [];
    for (const course of courses) {
      data.push(this.toResponse(course.name, course.courseId));
    }

    return data;
  }
}
