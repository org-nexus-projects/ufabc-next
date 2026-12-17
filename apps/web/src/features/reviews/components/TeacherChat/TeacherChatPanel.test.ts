import { delay, http, HttpResponse } from 'msw';
import { createPinia } from 'pinia';
import { defineComponent, h } from 'vue';
import { VApp } from 'vuetify/components';

import { eventTracker } from '@/helpers/EventTracker';
import { WebEvent } from '@/helpers/WebEvent';
import { server } from '@/mocks/server';
import {
  defaultPlugins,
  render,
  screen,
  userEvent,
  waitFor,
} from '@/test-utils';

import { TeacherChatButton, TeacherChatPanel } from '.';

const baseUrl = import.meta.env.VITE_API_BASE_URL;
const props = {
  subjectId: 'subject-1',
  subjectName: 'Disciplina Fictícia',
  teacherId: 'teacher-1',
  teacherName: 'Docente Fictício',
};

const Page = defineComponent({
  setup: () => () =>
    h(VApp, null, () => [h(TeacherChatPanel), h(TeacherChatButton, props)]),
});

function renderPage() {
  return render(Page, {
    global: { plugins: [...defaultPlugins, createPinia()] },
  });
}

describe('<TeacherChatPanel />', () => {
  test('sends the conversation and renders the answer', async () => {
    let requestBody: unknown;
    server.use(
      http.post(
        `${baseUrl}/v2/teachers/teacher-1/chat`,
        async ({ request }) => {
          requestBody = await request.json();
          return HttpResponse.json({
            answer: 'Duas provas e um projeto.',
            sources: {
              commentsCount: 12,
              enrollmentsCount: 5,
              hasPlan: true,
              subjectName: 'Disciplina Fictícia',
            },
            usage: { remainingToday: 19 },
          });
        }
      )
    );

    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /Perguntar à IA/ }));
    await user.type(screen.getByLabelText('Sua pergunta'), 'Como é a prova?');
    await user.click(screen.getByRole('button', { name: 'Enviar pergunta' }));

    expect(
      await screen.findByText('Duas provas e um projeto.')
    ).toBeInTheDocument();
    expect(
      screen.getByText(/19 perguntas\s+restantes hoje/)
    ).toBeInTheDocument();
    expect(requestBody).toEqual({
      messages: [{ content: 'Como é a prova?', role: 'user' }],
      subjectId: 'subject-1',
    });
  });

  test('keeps a long previous answer in the history of the next question', async () => {
    const longAnswer = 'Resposta detalhada. '.repeat(40);
    const bodies: unknown[] = [];
    server.use(
      http.post(
        `${baseUrl}/v2/teachers/teacher-1/chat`,
        async ({ request }) => {
          bodies.push(await request.json());
          return HttpResponse.json({
            answer: bodies.length === 1 ? longAnswer : 'Na semana 7.',
            sources: {
              commentsCount: 0,
              enrollmentsCount: 0,
              hasPlan: true,
              subjectName: 'Disciplina Fictícia',
            },
            usage: { remainingToday: 18 },
          });
        }
      )
    );

    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /Perguntar à IA/ }));
    await user.click(screen.getByText('Como é a avaliação?'));
    await screen.findByText(longAnswer.trim());
    await user.type(screen.getByLabelText('Sua pergunta'), 'E a P1?');
    await user.click(screen.getByRole('button', { name: 'Enviar pergunta' }));

    expect(await screen.findByText('Na semana 7.')).toBeInTheDocument();
    expect(bodies[1]).toMatchObject({
      messages: [
        { content: 'Como é a avaliação?', role: 'user' },
        { role: 'assistant' },
        { content: 'E a P1?', role: 'user' },
      ],
    });
  });

  test('the page button toggles the side panel', async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /Perguntar à IA/ }));
    expect(screen.getByText('Pergunte sobre Docente')).toBeVisible();

    await user.click(
      screen.getAllByRole('button', { name: 'Fechar chat' })[0]!
    );
    expect(
      screen.getByRole('button', { name: /Perguntar à IA/ })
    ).toBeInTheDocument();
  });

  test('shows the API message when the daily limit is reached', async () => {
    server.use(
      http.post(`${baseUrl}/v2/teachers/teacher-1/chat`, () =>
        HttpResponse.json(
          {
            translatedDescription:
              'Você atingiu o limite de 20 perguntas por dia.',
          },
          { status: 429 }
        )
      )
    );

    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /Perguntar à IA/ }));
    await user.click(screen.getByText('Como é a avaliação?'));

    expect(
      await screen.findByText('Você atingiu o limite de 20 perguntas por dia.')
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryAllByTestId('chat-message')).toHaveLength(0)
    );
  });

  test('shows a loading answer while waiting for the reply', async () => {
    server.use(
      http.post(`${baseUrl}/v2/teachers/teacher-1/chat`, async () => {
        await delay(200);
        return HttpResponse.json({
          answer: 'Duas provas.',
          sources: {
            commentsCount: 0,
            enrollmentsCount: 0,
            hasPlan: true,
            subjectName: 'Disciplina Fictícia',
          },
          usage: { remainingToday: 19 },
        });
      })
    );

    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /Perguntar à IA/ }));
    await user.click(screen.getByText('Como é a avaliação?'));

    expect(await screen.findByTestId('chat-answer-loading')).toBeVisible();
    expect(await screen.findByText('Duas provas.')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        screen.queryByTestId('chat-answer-loading')
      ).not.toBeInTheDocument()
    );
  });

  test('tracks the chat usage without sending the question text', async () => {
    const track = vi.spyOn(eventTracker, 'track');
    server.use(
      http.post(`${baseUrl}/v2/teachers/teacher-1/chat`, () =>
        HttpResponse.json({
          answer: 'Duas provas.',
          sources: {
            commentsCount: 0,
            enrollmentsCount: 0,
            hasPlan: true,
            subjectName: 'Disciplina Fictícia',
          },
          usage: { remainingToday: 19 },
        })
      )
    );

    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole('button', { name: /Perguntar à IA/ }));
    await user.click(screen.getByText('Como é a avaliação?'));
    await screen.findByText('Duas provas.');
    await user.click(
      screen.getAllByRole('button', { name: 'Fechar chat' })[0]!
    );

    expect(track.mock.calls.map(([event]) => event)).toEqual([
      WebEvent.TEACHER_CHAT_OPENED,
      WebEvent.TEACHER_CHAT_SUGGESTION_CLICKED,
      WebEvent.TEACHER_CHAT_MESSAGE_SENT,
      WebEvent.TEACHER_CHAT_ANSWERED,
      WebEvent.TEACHER_CHAT_CLOSED,
    ]);
    expect(JSON.stringify(track.mock.calls)).not.toContain('avaliação');
  });
});
