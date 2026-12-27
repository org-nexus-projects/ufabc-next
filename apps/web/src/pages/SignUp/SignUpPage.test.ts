import { http, HttpResponse } from 'msw';
import { createPinia, setActivePinia } from 'pinia';
import * as vuetify from 'vuetify';

import { createMockJwt } from '@/mocks/jwt';
import { server } from '@/mocks/server';
import { user as mockedUser } from '@/mocks/users';
import { useAuthStore } from '@/stores/auth';
import { render, screen, userEvent } from '@/test-utils';

import { SignUpPage } from '.';

describe('<SignUpPage />', () => {
  let authStore: ReturnType<typeof useAuthStore>;

  beforeEach(() => {
    setActivePinia(createPinia());
    authStore = useAuthStore();
    authStore.authenticate(createMockJwt(mockedUser));
  });

  afterEach(() => {
    authStore.logOut();
  });
  test('render sm and down screen', async () => {
    vi.spyOn(vuetify, 'useDisplay').mockImplementation(
      () =>
        ({
          smAndDown: true,
        }) as unknown as ReturnType<typeof vuetify.useDisplay>
    );

    render(SignUpPage, {
      global: {
        stubs: ['router-link'],
      },
    });

    expect(
      screen.getByAltText(/Pessoa meditando na frente do computador/)
    ).toBeInTheDocument();
    expect(screen.getByText(/O que você faz na UFABC\?/)).toBeInTheDocument();
  });
  test('fill form as teacher', async () => {
    const user = await userEvent.setup();
    render(SignUpPage, {
      global: {
        stubs: ['router-link'],
      },
    });

    await user.click(screen.getByText(/Professor/i));

    expect(screen.getByText(/Estamos trabalhando nisso!/i)).toBeInTheDocument();
  });

  test('shows the translated error when the RA does not exist', async () => {
    server.use(
      http.get('*/users/check-email', () =>
        HttpResponse.json(
          {
            message: 'No student found for this RA',
            translatedDescription: 'O RA digitado não existe.',
          },
          { status: 400 }
        )
      )
    );
    const user = await userEvent.setup();
    render(SignUpPage, { global: { stubs: ['router-link'] } });
    await user.click(screen.getByText('Aluno'));

    await user.type(screen.getByLabelText('Insira seu RA'), '11202012345');
    await user.type(screen.getByLabelText('Confirme seu RA'), '11202012345');
    await user.tab();

    expect(
      await screen.findByText('O RA digitado não existe.')
    ).toBeInTheDocument();
  });
});
