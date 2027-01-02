import { type InferSchemaType, Schema, model } from 'mongoose';

const teacherSchema = new Schema(
  {
    name: { type: String, required: true },
    alias: { type: [String], default: [] },
    siape: { type: String, required: false },
    externalKey: { type: String, required: false },
  },
  {
    timestamps: true,
  }
);

teacherSchema.pre('save', function () {
  if (this.isNew || this.isModified('name')) {
    this.name = this.name.toLowerCase();
  }
});

teacherSchema.index(
  {
    name: 'text',
    alias: 'text',
  },
  {
    weights: {
      name: 10,
      alias: 5,
    },
    name: 'TeacherTextSearch',
  }
);

teacherSchema.index(
  { siape: 1 },
  { unique: true, name: 'TeacherSiapeIndex', sparse: true }
);
teacherSchema.index(
  { externalKey: 1 },
  { unique: true, name: 'TeacherExternalKeyIndex', sparse: true }
);

export type Teacher = InferSchemaType<typeof teacherSchema>;
export type TeacherDocument = ReturnType<(typeof TeacherModel)['hydrate']>;
export const TeacherModel = model<Teacher>('teachers', teacherSchema);
