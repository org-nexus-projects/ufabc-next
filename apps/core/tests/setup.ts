import { startTestStack } from '@next/testing/containers';
import { afterAll, inject } from 'vitest';

const stack = await startTestStack({ localstackUrl: inject('localstackUrl') });

for (const [key, value] of Object.entries(stack.config)) {
  process.env[key] = String(value);
}

afterAll(() => stack.stop());
