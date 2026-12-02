{
  const database = db.getSiblingDB('ufabc-matricula');
  const subject = database.subjects.findOne({ name: 'Geometria Analítica' });

  if (!subject) {
    throw new Error(
      'A disciplina Geometria Analítica precisa estar no banco para criar o comentário de exemplo.'
    );
  }

  const teacherId = ObjectId('091fea1312d929985ce9388b');
  const enrollmentId = ObjectId('8037173465487487ff3f2f5f');
  const commentId = ObjectId('71155e513ecccec8c171fe1d');
  const ra = 1234567890;
  const now = new Date();
  const timestamps = { createdAt: now, updatedAt: now };

  database.teachers.updateOne(
    { _id: teacherId },
    { $setOnInsert: { name: 'docente de exemplo', alias: [], ...timestamps } },
    { upsert: true }
  );

  database.enrollments.updateOne(
    { _id: enrollmentId },
    {
      $setOnInsert: {
        ra,
        year: 2024,
        quad: 3,
        season: '2024:3',
        disciplina: subject.name,
        subject: subject._id,
        teoria: teacherId,
        mainTeacher: teacherId,
        conceito: 'A',
        creditos: subject.creditos,
        comments: ['teoria'],
        ...timestamps,
      },
    },
    { upsert: true }
  );

  database.comments.updateOne(
    { _id: commentId },
    {
      $setOnInsert: {
        comment:
          'Comentário fictício de exemplo. As aulas de teoria tinham explicações claras e exercícios para praticar.',
        ra: String(ra),
        type: 'teoria',
        active: true,
        viewers: 0,
        enrollment: enrollmentId,
        teacher: teacherId,
        subject: subject._id,
        reactionsCount: { like: 0, recommendation: 0, star: 0 },
        ...timestamps,
      },
    },
    { upsert: true }
  );
}
