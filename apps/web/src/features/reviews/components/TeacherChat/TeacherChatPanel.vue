<template>
  <v-navigation-drawer
    :model-value="chat.isOpen"
    location="right"
    :width="mobile ? undefined : 400"
    :temporary="mobile"
    :class="['teacher-chat-panel', { 'teacher-chat-panel--mobile': mobile }]"
    aria-label="Chat com IA sobre o professor"
    data-testid="teacher-chat-panel"
    @update:model-value="onDrawerToggle"
  >
    <div class="d-flex flex-column fill-height">
      <div class="d-flex align-center px-4 py-3">
        <v-icon icon="mdi-creation" color="primary" class="mr-2" />
        <div class="flex-grow-1">
          <p class="text-subtitle-1 font-weight-bold mb-0">
            Pergunte sobre {{ firstName }}
          </p>
          <p class="text-caption text-next-light-gray mb-0">
            {{ scopeLabel }}
          </p>
        </div>
        <v-btn
          icon="mdi-close"
          variant="text"
          size="small"
          aria-label="Fechar chat"
          @click="chat.close()"
        />
      </div>

      <v-divider />

      <div ref="threadRef" class="teacher-chat-thread flex-grow-1 px-4 py-4">
        <div v-if="messages.length === 0" class="text-body-2">
          <p class="mb-3">
            Tire dúvidas sobre avaliação, provas e desempenho das turmas de
            {{ firstName }}. As respostas usam só os dados do UFABC next.
          </p>
          <p class="text-caption text-next-light-gray mb-2">Sugestões</p>
          <v-list density="compact" class="pa-0 bg-transparent">
            <v-list-item
              v-for="(suggestion, index) in suggestions"
              :key="suggestion"
              :title="suggestion"
              prepend-icon="mdi-arrow-right"
              rounded="lg"
              class="teacher-chat-suggestion mb-1"
              @click="sendSuggestion(suggestion, index)"
            />
          </v-list>
        </div>

        <div
          v-for="(message, index) in messages"
          :key="index"
          :class="[
            'd-flex mb-3',
            message.role === 'user' ? 'justify-end' : 'justify-start',
          ]"
        >
          <div
            :class="[
              'teacher-chat-bubble text-body-2',
              message.role === 'user'
                ? 'teacher-chat-bubble--user'
                : 'teacher-chat-bubble--assistant',
            ]"
            data-testid="chat-message"
          >
            {{ displayText(message.content) }}
          </div>
        </div>

        <div v-if="isPending" class="d-flex justify-start mb-3">
          <div
            class="teacher-chat-bubble teacher-chat-bubble--assistant teacher-chat-bubble--loading"
            role="status"
            aria-label="Gerando resposta"
            data-testid="chat-answer-loading"
          >
            <v-skeleton-loader type="text@2" class="bg-transparent" />
          </div>
        </div>

        <p v-if="errorMessage" class="text-caption text-error mt-1">
          {{ errorMessage }}
        </p>
      </div>

      <v-divider />

      <div class="px-3 pt-3 pb-2">
        <form
          class="teacher-chat-input d-flex align-center pl-3"
          @submit.prevent="send()"
        >
          <v-text-field
            ref="inputRef"
            v-model="draft"
            :disabled="isPending || remainingToday === 0"
            :maxlength="MAX_LENGTH"
            placeholder="Faça uma pergunta..."
            variant="plain"
            density="compact"
            hide-details
            aria-label="Sua pergunta"
          />
          <v-btn
            type="submit"
            icon="mdi-send"
            variant="text"
            color="primary"
            :disabled="!canSend"
            aria-label="Enviar pergunta"
          />
        </form>
        <p class="text-caption text-next-light-gray mt-2 mb-0">
          Respostas geradas por IA a partir de avaliações de alunos, conceitos e
          do plano de ensino; podem conter erros.
          <span v-if="remainingToday !== null">
            {{ remainingToday }} pergunta{{
              remainingToday === 1 ? '' : 's'
            }}
            restante{{ remainingToday === 1 ? '' : 's' }} hoje.
          </span>
        </p>
      </div>
    </div>
  </v-navigation-drawer>
</template>

<script lang="ts" setup>
import {
  Reviews,
  type RequestError,
  type TeacherChatMessage,
} from '@next/services';
import { useMutation } from '@tanstack/vue-query';
import type { AxiosError } from 'axios';
import { computed, nextTick, ref, watch } from 'vue';
import { useDisplay } from 'vuetify';

import { eventTracker } from '@/helpers/EventTracker';
import { WebEvent } from '@/helpers/WebEvent';
import { useTeacherChatStore } from '@/stores/teacherChat';

const MAX_LENGTH = 500;
const MAX_HISTORY = 9;

const chat = useTeacherChatStore();
const { mobile } = useDisplay();

const draft = ref('');
const messages = ref<TeacherChatMessage[]>([]);
const remainingToday = ref<number | null>(null);
const errorMessage = ref('');
const threadRef = ref<HTMLElement | null>(null);
const inputRef = ref<{ focus: () => void } | null>(null);

function focusInput() {
  void nextTick(() => inputRef.value?.focus());
}

watch(
  () => chat.isOpen,
  (isOpen) => {
    if (isOpen) {
      focusInput();
    }
  }
);

const firstName = computed(
  () => chat.teacherName.split(' ')[0] || 'este professor'
);

const scopeLabel = computed(() =>
  chat.subjectId
    ? `Disciplina: ${chat.subjectName}`
    : 'Todas as disciplinas. Selecione uma na página para incluir o plano de ensino.'
);

const suggestions = computed(() =>
  chat.subjectId
    ? [
        'Como é a avaliação?',
        'Quando são as provas?',
        'A turma costuma ir bem?',
      ]
    : ['Como é a didática?', 'Cobra presença?', 'Em qual matéria vai melhor?']
);

watch(
  () => [chat.teacherId, chat.subjectId],
  () => {
    messages.value = [];
    errorMessage.value = '';
  }
);

function displayText(content: string) {
  return content.replaceAll('**', '').replaceAll(/^#+\s*/gmu, '');
}

function scrollToBottom() {
  void nextTick(() => {
    const thread = threadRef.value;
    if (thread) {
      thread.scrollTop = thread.scrollHeight;
    }
  });
}

const { mutate, isPending } = useMutation({
  mutationFn: ({
    history,
    question,
  }: {
    history: TeacherChatMessage[];
    question: string;
  }) =>
    Reviews.chatWithTeacher(chat.teacherId, {
      history,
      question,
      subjectId: chat.subjectId || undefined,
    }),
  onError: (error: AxiosError<RequestError>) => {
    eventTracker.track(WebEvent.TEACHER_CHAT_FAILED, {
      status: error.response?.status ?? null,
      teacherId: chat.teacherId,
    });
    messages.value.pop();
    errorMessage.value =
      error.response?.data?.translatedDescription ??
      'Não foi possível responder agora. Tente novamente.';
    scrollToBottom();
  },
  onSuccess: (response) => {
    eventTracker.track(WebEvent.TEACHER_CHAT_ANSWERED, {
      remainingToday: response.usage.remainingToday,
      teacherId: chat.teacherId,
    });
    messages.value.push({ content: response.answer, role: 'assistant' });
    remainingToday.value = response.usage.remainingToday;
    scrollToBottom();
  },
});

watch(isPending, (pending) => {
  if (!pending && chat.isOpen) {
    focusInput();
  }
});

const canSend = computed(
  () =>
    draft.value.trim().length > 0 &&
    !isPending.value &&
    remainingToday.value !== 0
);

function onDrawerToggle(value: boolean) {
  if (!value) {
    chat.close();
  }
}

function send(text?: string) {
  const content = (text ?? draft.value).trim().slice(0, MAX_LENGTH);
  if (!content || isPending.value) {
    return;
  }

  errorMessage.value = '';
  const history = messages.value.slice(-MAX_HISTORY);
  messages.value.push({ content, role: 'user' });
  draft.value = '';
  eventTracker.track(WebEvent.TEACHER_CHAT_MESSAGE_SENT, {
    hasSubject: Boolean(chat.subjectId),
    teacherId: chat.teacherId,
    turn: messages.value.filter((message) => message.role === 'user').length,
  });
  scrollToBottom();
  mutate({ history, question: content });
}

function sendSuggestion(suggestion: string, index: number) {
  eventTracker.track(WebEvent.TEACHER_CHAT_SUGGESTION_CLICKED, {
    suggestionIndex: index,
    teacherId: chat.teacherId,
  });
  send(suggestion);
}
</script>

<style scoped>
.teacher-chat-thread {
  min-height: 0;
  overflow-y: auto;
}

.teacher-chat-panel--mobile {
  width: 100% !important;
}

.teacher-chat-suggestion {
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
}

.teacher-chat-input {
  border: 1px solid rgba(var(--v-border-color), var(--v-border-opacity));
  border-radius: 12px;
}

.teacher-chat-bubble {
  border-radius: 12px;
  max-width: 85%;
  padding: 8px 12px;
  white-space: pre-wrap;
}

.teacher-chat-bubble--user {
  background-color: rgb(var(--v-theme-primary));
  color: rgb(var(--v-theme-on-primary));
}

.teacher-chat-bubble--assistant {
  background-color: rgba(var(--v-theme-primary), 0.08);
}

.teacher-chat-bubble--loading {
  min-width: 60%;
}
</style>
