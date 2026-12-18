import { defineEmulator } from 'emulate';

export type SigaaState = {
  sessions: Partial<Record<string, { login: string; ra: number }>>;
};

export const sigaaDefinition = defineEmulator({
  name: 'sigaa',
  state: (): SigaaState => ({ sessions: {} }),
  setup({ app, state }) {
    app.get('/sigaa/verMenuPrincipal.do', (c) => {
      const cookie = c.req.header('cookie') ?? '';
      const session = state.sessions[cookie.replace('JSESSIONID=', '')];
      if (!session) {
        return c.html('<form name="loginForm"></form>');
      }

      return c.html(`
        <div id="info-sistema">
          <div>
            <span class="usuario">${session.login}</span>
            <span class="sair-sistema"><a href="/sigaa/logar.do">SAIR</a></span>
          </div>
        </div>
        <table id="agenda-docente">
          <tr><td>Matrícula:</td><td>${session.ra}</td></tr>
        </table>
      `);
    });
  },
});
