import { describe, expect, it } from 'vitest';

import { ComponentsRepository } from '../../src/repositories/components-repository.js';

const repository = new ComponentsRepository();

describe('buildCodigoPrefixConditions', () => {
  it('accepts the code with and without the curriculum suffix', () => {
    expect(repository.buildCodigoPrefixConditions(['BCJ0203'])).toEqual([
      { codigo: { $regex: '^BCJ0203(-\\d{1,2})?$' } },
    ]);
  });

  it('builds one condition per code', () => {
    const conditions = repository.buildCodigoPrefixConditions(['BCJ0203', 'MCTA001']);

    expect(conditions).toHaveLength(2);
    expect(conditions[1]).toEqual({
      codigo: { $regex: '^MCTA001(-\\d{1,2})?$' },
    });
  });

  it('returns no conditions for no codes', () => {
    expect(repository.buildCodigoPrefixConditions([])).toEqual([]);
  });
});
