import { describe, expect, it } from 'vitest';

import { cmccPlanJob } from '../../src/jobs/cmcc-plans.js';
import { pdfDownloadJob } from '../../src/jobs/components-archive-processing-flow.js';

const BLOCKED_URLS = [
  'http://127.0.0.1:5000/health',
  'http://169.254.169.254/latest/meta-data/',
  'https://172.17.0.1/',
  'https://example.org/file.pdf',
  'https://moodle.ufabc.edu.br:9000/file.pdf',
  'https://moodle.ufabc.edu.br@example.org/file.pdf',
  'https://moodle.ufabc.edu.br.example.org/file.pdf',
  'https://fakeufabc.edu.br/file.pdf',
];

function acceptsPdfJob(rawUrl: string) {
  const result = pdfDownloadJob.config.inputSchema?.safeParse({
    component: 'Bases Matemáticas',
    componentId: 'component-id',
    rawUrl,
  });
  return result?.success;
}

function acceptsCmccJob(url: string) {
  const result = cmccPlanJob.config.inputSchema?.safeParse({
    componentId: 'component-id',
    url,
  });
  return result?.success;
}

describe('download job urls', () => {
  it.each(BLOCKED_URLS)('refuses %s', (url) => {
    expect(acceptsPdfJob(url)).toBe(false);
    expect(acceptsCmccJob(url)).toBe(false);
  });

  it('accepts university files', () => {
    expect(
      acceptsPdfJob('https://moodle.ufabc.edu.br/pluginfile.php/1/plano.pdf')
    ).toBe(true);
    expect(acceptsPdfJob('https://gradmat.ufabc.edu.br/plano.pdf')).toBe(true);
  });

  it('accepts only the CMCC site for CMCC plans', () => {
    expect(
      acceptsCmccJob('https://cds2.cmcc.ufabc.edu.br/planoensino/plano.pdf')
    ).toBe(true);
    expect(acceptsCmccJob('https://moodle.ufabc.edu.br/plano.pdf')).toBe(false);
  });
});
