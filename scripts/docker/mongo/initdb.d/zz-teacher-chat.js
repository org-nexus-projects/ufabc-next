{
  const database = db.getSiblingDB('ufabc-matricula');
  const subject = database.subjects.findOne({ name: 'Geometria Analítica' });

  if (!subject) {
    throw new Error(
      'A disciplina Geometria Analítica precisa estar no banco para o exemplo do chat sobre docentes.'
    );
  }

  const teacherId = ObjectId('091fea1312d929985ce9388b');
  const summaryId = ObjectId('6a1f0c2e9b3d4e5f60718293');
  const componentId = ObjectId('6a1f0c2e9b3d4e5f60718294');
  const planId = ObjectId('6a1f0c2e9b3d4e5f60718295');
  const now = new Date();
  const timestamps = { createdAt: now, updatedAt: now };

  database.users.updateOne(
    { ra: 1234567890 },
    { $addToSet: { permissions: 'teacher-chat' } }
  );

  database.teachers.updateOne(
    { _id: teacherId },
    { $setOnInsert: { name: 'docente de exemplo', alias: [], ...timestamps } },
    { upsert: true }
  );

  database.summaries.updateOne(
    { _id: summaryId },
    {
      $setOnInsert: {
        teacher: teacherId,
        subject: null,
        status: 'active',
        summary:
          'Resumo fictício de exemplo. Alunos dizem que as aulas são organizadas e que as listas ajudam nas provas.',
        commentsCount: 12,
        didacticQuality: 4,
        takesAttendance: false,
        usesMoodle: true,
        usesSigaa: null,
        model: 'exemplo',
        promptVersion: 'exemplo',
        oldestComment: now,
        newestComment: now,
        ...timestamps,
      },
    },
    { upsert: true }
  );

  ['A', 'A', 'B', 'B', 'B', 'C', 'D', 'F'].forEach((conceito, index) => {
    database.enrollments.updateOne(
      { _id: ObjectId(`6a1f0c2e9b3d4e5f607182a${index}`) },
      {
        $setOnInsert: {
          ra: 1000000000 + index,
          year: 2025,
          quad: 1,
          season: '2025:1',
          disciplina: subject.name,
          subject: subject._id,
          teoria: teacherId,
          mainTeacher: teacherId,
          conceito,
          cr_acumulado: 3,
          creditos: subject.creditos,
          ...timestamps,
        },
      },
      { upsert: true }
    );
  });

  database.disciplinas.updateOne(
    { _id: componentId },
    {
      $setOnInsert: {
        disciplina: subject.name,
        subject: subject._id,
        teoria: teacherId,
        pratica: null,
        year: 2026,
        quad: 1,
        season: '2026:1',
        turno: 'diurno',
        turma: 'A1',
        vagas: 60,
        codigo: 'EX0001-15',
        campus: 'sbc',
        ideal_quad: false,
        uf_cod_turma: 'DA1EX0001-15SB',
        ...timestamps,
      },
    },
    { upsert: true }
  );

  database.component_plans.updateOne(
    { _id: planId },
    {
      $setOnInsert: {
        component: componentId,
        extractedAt: now,
        planning: {
          objectives: 'Objetivos fictícios de exemplo.',
          syllabus: 'Ementa fictícia de exemplo.',
          methodology: 'Aulas expositivas e listas semanais.',
          assessment: 'P1 (40%), P2 (40%) e listas (20%).',
        },
        schedule: [
          { date: '10/03/2026', lesson: 'Apresentação da disciplina' },
          { date: '14/04/2026', lesson: 'Prova 1' },
          { date: '19/05/2026', lesson: 'Prova 2' },
        ],
        timetable: [],
        ...timestamps,
      },
    },
    { upsert: true }
  );
}
