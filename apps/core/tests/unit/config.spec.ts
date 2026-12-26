import { afterEach, describe, expect, it, vi } from 'vitest';

describe('Config', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.resetModules();
  });

  it('matches allowed origins the way browsers send them', async () => {
    vi.stubEnv(
      'ALLOWED_ORIGINS',
      'https://matricula.ufabc.edu.br/, https://sig.ufabc.edu.br'
    );
    vi.resetModules();

    const { Config } = await import('@/config.js');

    expect(Config.ALLOWED_ORIGINS).toEqual([
      'https://matricula.ufabc.edu.br',
      'https://sig.ufabc.edu.br',
    ]);
  });

  it('reads USE_LOCALSTACK="false" as false', async () => {
    vi.stubEnv('USE_LOCALSTACK', 'false');
    vi.resetModules();

    const { Config } = await import('@/config.js');

    expect(Config.USE_LOCALSTACK).toBe(false);
  });
});
