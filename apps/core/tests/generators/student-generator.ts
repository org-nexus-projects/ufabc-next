import { randomInt, randomUUID } from 'node:crypto';

const GRADES = ['A', 'B', 'C', 'D', 'O', 'F'] as const;

export class StudentGenerator {
  word() {
    return Array.from({ length: 20 }, () =>
      String.fromCodePoint(randomInt(97, 123))
    ).join('');
  }

  student() {
    return {
      login: `student.${randomUUID()}`,
      ra: randomInt(10_000_000, 99_999_999),
    };
  }

  sigaaAccess() {
    return {
      sessionId: randomUUID(),
      viewId: `j_id${randomInt(1, 10_000)}`,
    };
  }

  component() {
    const code = `TST${randomInt(100_000, 1_000_000)}-${randomInt(10, 30)}`;
    const grade = GRADES[randomInt(GRADES.length)];

    return {
      UFCode: code,
      category: 'mandatory',
      class: `NA${randomInt(1, 10)}${code}SA`,
      credits: randomInt(2, 7),
      grade,
      name: this.word(),
      period: String(randomInt(1, 4)),
      status: ['O', 'F'].includes(grade) ? 'Reprovado' : 'Aprovado',
      teachers: [],
      year: String(randomInt(2020, 2026)),
    };
  }

  studentSynced(student: { login: string; ra: number }) {
    const course = this.word();
    const ra = String(student.ra);
    const timestamp = new Date().toISOString();

    return {
      data: {
        coefficients: {
          ca: randomInt(1, 400) / 100,
          caece: 0,
          caik: 0,
          cp: randomInt(1, 100) / 100,
          cpece: 0,
          cr: randomInt(1, 400) / 100,
          crece: 0,
          ik: randomInt(1, 100) / 100,
          ikece: 0,
        },
        components: [this.component(), this.component(), this.component()],
        graduations: {
          campus: 'sa',
          completedExtensionCredits: 0,
          completedFreeCredits: 0,
          completedLimitedCredits: 0,
          completedMandatoryCredits: 0,
          completedTotalCredits: 0,
          course,
          extensionCredits: 0,
          freeCredits: 0,
          limitedCredits: 0,
          mandatoryCredits: 0,
          shift: 'n',
          totalCredits: 0,
        },
        login: student.login,
        ra,
        student: {
          campus: 'sa',
          course,
          name: 'Estudante Sintético',
          ra,
          shift: 'n',
          startedAt: '2020.1',
        },
        timestamp,
      },
      deliveryId: randomUUID(),
      event: 'student.synced',
      timestamp,
    };
  }
}
