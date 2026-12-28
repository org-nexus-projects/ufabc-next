import type { Types } from 'mongoose';

type TeacherModel = {
  _id: Types.ObjectId;
  name: string;
};

export class TeacherMapper {
  toResponse(teacher: TeacherModel) {
    return {
      _id: teacher._id.toString(),
      name: teacher.name,
    };
  }
}
