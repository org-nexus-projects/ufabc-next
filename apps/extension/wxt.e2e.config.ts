import { defineConfig } from 'wxt';

import baseConfig from './wxt.config';

export default defineConfig({
  ...baseConfig,
  outDir: '.output/e2e',
});
