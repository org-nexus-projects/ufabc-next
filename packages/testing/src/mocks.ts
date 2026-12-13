import nock from 'nock';

export const MOODLE_ARCHIVE_TEST_EMAIL = 'arquivos@aluno.ufabc.edu.br';

export const moodleMock = {
  cleanup: () => {
    nock.cleanAll();
  },
  setupArchiveFlow: (componentId: number, componentName: string) => {
    const scope = nock('https://moodle.ufabc.edu.br')
      .post('/lib/ajax/service.php')
      .query(true)
      .reply(200, [
        {
          data: {
            courses: [
              {
                fullname: componentName,
                id: componentId,
                idnumber: 'MCTA001',
                shortname: 'MCTA001-24',
                startdate: 1_706_745_600,
                viewurl: `https://moodle.ufabc.edu.br/course/${componentId}`,
              },
            ],
          },
        },
      ]);

    nock('https://moodle.ufabc.edu.br')
      .get('/user/profile.php')
      .reply(
        200,
        `<html><body><div id="region-main"><div><div><div class="userprofile"><div><section><div><ul><li>RA</li><li><dl><dd><a href="mailto:${MOODLE_ARCHIVE_TEST_EMAIL}">${MOODLE_ARCHIVE_TEST_EMAIL}</a></dd></dl></li></ul></div></section></div></div></div></div></body></html>`,
        { 'Content-Type': 'text/html' }
      );

    nock('https://moodle.ufabc.edu.br')
      .get('/user/index.php')
      .query(true)
      .reply(
        200,
        `<html><body><table class="generaltable"><tr><td><a href="https://moodle.ufabc.edu.br/user/view.php?id=1&course=${componentId}">Teacher Name</a></td></tr></table></body></html>`,
        { 'Content-Type': 'text/html' }
      );

    nock('https://moodle.ufabc.edu.br')
      .get(`/course/${componentId}`)
      .query(true)
      .reply(200, `<a href="https://moodle.com/file.pdf"><span>PDF</span></a>`);

    nock('https://moodle.com')
      .head('/file.pdf')
      .reply(200, '', { 'content-type': 'application/pdf' })
      .get('/file.pdf')
      .reply(200, Buffer.from('PDF_DATA'));

    return scope;
  },
};
