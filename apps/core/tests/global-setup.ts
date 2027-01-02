import { startLocalstack } from '@next/testing/containers';
import type { TestProject } from 'vitest/node';

declare module 'vitest' {
  // oxlint-disable-next-line typescript/consistent-type-definitions
  interface ProvidedContext {
    localstackUrl: string;
  }
}

// One LocalStack for the whole run: starting one per spec file sometimes fails.
export default async function setupLocalstack(project: TestProject) {
  const localstack = await startLocalstack();
  project.provide('localstackUrl', localstack.url);

  return localstack.stop;
}
