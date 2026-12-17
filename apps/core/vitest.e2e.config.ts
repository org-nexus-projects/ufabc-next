import { mergeConfig } from 'vitest/config';

import baseConfig from './vitest.config.ts';

export default mergeConfig(baseConfig, {
  test: {
    include: ['tests/e2e/**/*.e2e.ts'],
  },
});
