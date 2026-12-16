import { handleCalendar } from '@/features/calengrade/utils/calendar';
import { handleSummary } from '@/features/calengrade/utils/summary';

const SUMMARY = [
  'NAMCTB001-17SA - Álgebra Linear A1-Noturno (6 - 0 - 5)',
  'Campus Santo André',
  'Segunda-feira das 19:00, semanal',
  'Quarta-feira das 21:00 às 23:00, semanal',
].join('\n');

describe('handleSummary', () => {
  test('ignores a class time without an end and still builds the calendar', () => {
    const classes = handleSummary(SUMMARY);

    expect(classes[0].times).toStrictEqual([
      { day: 'Quarta-feira', end: '23:00', repeat: 'semanal', start: '21:00' },
    ]);

    const calendar = handleCalendar({
      classes,
      endDate: '2026-12-19',
      startDate: '2026-09-21',
    });

    expect(calendar).toContain('BYDAY=WE');
    expect(calendar).not.toContain('BYDAY=MO');
  });
});
