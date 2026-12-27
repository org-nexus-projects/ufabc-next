import { http, HttpResponse } from 'msw';
import { useRouter } from 'vue-router';

import { server } from '@/mocks/server';
import { render, screen, userEvent } from '@/test-utils';

import { RecoveryPage } from '.';

vi.mock('vue-router', async () => ({
  useRouter: vi.fn(),
  createRouter: vi.fn(() => ({
    beforeEach: vi.fn(),
  })),
  createWebHistory: vi.fn(),
}));

describe('<RecoveryPage />', () => {
  beforeEach(() => {
    vi.mocked(useRouter).mockReturnValue({
      go: vi.fn(),
      push: vi.fn(),
    } as unknown as ReturnType<typeof useRouter>);
  });

  test('click go back button', async () => {
    const user = await userEvent.setup();
    render(RecoveryPage);

    await user.click(screen.getByRole('button', { name: /Anterior/i }));

    expect(useRouter().go).toHaveBeenCalledWith(-1);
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
    render(RecoveryPage);

    await user.type(screen.getByLabelText('Insira seu RA'), '11202012345');
    await user.type(screen.getByLabelText('Confirme seu RA'), '11202012345');
    await user.tab();

    expect(
      await screen.findByText('O RA digitado não existe.')
    ).toBeInTheDocument();
  });
});
