type TeacherModel = {
  _id: { toString: () => string };
  name: string;
};

type TeacherSearchResult = {
  data: TeacherModel[];
  total: number;
};

export class TeacherMapper {
  toResponse(teacher: TeacherModel) {
    return {
      _id: teacher._id.toString(),
      name: teacher.name,
    };
  }

  toSearchResponse(result: TeacherSearchResult) {
    const data = [];
    for (const teacher of result.data) {
      data.push(this.toResponse(teacher));
    }

    return { data, total: result.total };
  }
}
