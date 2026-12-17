import { defineEmulator } from 'emulate';

export type SigaaState = {
  sessions: Partial<
    Record<string, { login: string; ra: number; viewId: string }>
  >;
};

const LOGIN_PAGE = '<form name="loginForm"></form>';

export const sigaaDefinition = defineEmulator({
  name: 'sigaa',
  state: (): SigaaState => ({ sessions: {} }),
  setup({ app, state }) {
    const findSession = (cookie = '') =>
      state.sessions[cookie.replace('JSESSIONID=', '')];

    app.get('/sigaa/verMenuPrincipal.do', (c) => {
      if (!findSession(c.req.header('cookie'))) {
        return c.html(LOGIN_PAGE);
      }

      return c.html(`
        <div id="info-sistema">
          <div>
            <span class="sair-sistema"><a href="/sigaa/logar.do">SAIR</a></span>
          </div>
        </div>
      `);
    });

    app.get('/sigaa/portais/discente/discente.jsf', (c) => {
      const session = findSession(c.req.header('cookie'));
      if (!session) {
        return c.html(LOGIN_PAGE);
      }

      return c.html(`
        <!doctype html>
        <meta charset="utf-8">
        <input type="hidden" name="javax.faces.ViewState" value="${session.viewId}">
        <div id="agenda-docente">
          <table>
            <tbody>
              <tr><td>Matrícula:</td><td>${session.ra}</td></tr>
              <tr><td>E-Mail:</td><td>${session.login}@aluno.ufabc.edu.br</td></tr>
            </tbody>
          </table>
        </div>
        <table id="turmas-portal"></table>
      `);
    });
  },
});
