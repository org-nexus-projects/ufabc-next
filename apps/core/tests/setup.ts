import { startTestStack } from '@next/testing/containers';
import { afterAll } from 'vitest';

const stack = await startTestStack();

for (const [key, value] of Object.entries(stack.config)) {
  process.env[key] = String(value);
}

afterAll(() => stack.stop());
