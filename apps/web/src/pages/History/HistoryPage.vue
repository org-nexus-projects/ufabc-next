<template>
  <FeedbackAlert v-if="isErrorEnrollments" />
  <FeedbackAlert v-if="isErrorUser" />
  <ReviewDialog
    v-if="showDialog"
    :enrollment="selectedEnrollment"
    :show-dialog="showDialog"
    :tags="tags"
    @update:show-dialog="showDialog = $event"
  />
  <PaperCard title="Ficha individual do aluno" class="text-next-grey">
    <p class="mt-4">
      Esta ficha individual é uma réplica do que você podia encontrar no site do
      <a href="https://aluno.ufabc.edu.br/">Portal do Aluno</a>, hoje são
      informações do <a :href="studentRecordURL">Sigaa</a>
    </p>
    <p class="mt-4">
      Caso o seu histórico esteja desatualizado, basta acessar o Sigaa novamente
      utilizando a
      <a class="text-decoration-none" :href="extensionURL"
        >extensão do UFABC next</a
      >
      e as informações serão atualizadas.
    </p>
    <p class="mt-4">
      Se o nome de algum professor estiver errado, você pode corrigir clicando
      no botão "Fazer comentário" ao lado do nome do professor.
    </p>
    <div v-if="!!enrollments && !!user" class="chip-wrapper mt-4">
      <div class="chip">
        <span class="font-weight-bold">RA</span> {{ user.ra }}
      </div>
      <div class="chip">
        <v-icon icon="mdi-book-multiple" />
        {{ enrollments?.length }}
        {{
          enrollments?.length === 1
            ? 'Disciplina cursada'
            : 'Disciplinas cursadas'
        }}
      </div>
      <div class="chip">
        <v-btn
          icon="mdi-refresh"
          flat
          variant="text"
          size="x-small"
          aria-labelledby="extension-dialog"
          @click="handleOpenExtensionDialog"
        >
          <v-dialog v-model="extensionDialog" width="360">
            <v-card class="pa-4">
              <v-card-title class="text-h6 px-2">
                Atualizar histórico
              </v-card-title>
              <v-card-text class="text-subtitle-2 px-2">
                Para atualizar o seu histórico no UFABC next, é preciso ter a
                <a :href="extensionURL" target="_blank">extensão</a>
                instalada.
              </v-card-text>
              <v-card-actions class="justify-end">
                <v-btn
                  color="next-light-gray"
                  class="text-subtitle"
                  target="_blank"
                  :href="extensionURL"
                  @click="handleCloseExtensionDialog"
                >
                  Não tenho
                </v-btn>
                <v-btn
                  color="success"
                  class="text-subtitle"
                  target="_blank"
                  :href="studentRecordURL"
                  @click="handleCloseExtensionDialog"
                >
                  Já tenho instalado
                </v-btn>
              </v-card-actions>
            </v-card>
          </v-dialog>
          <v-tooltip
            id="extension-dialog"
            activator="parent"
            offset="1"
            location="bottom center"
          >
            Atualizar o histórico
          </v-tooltip>
          <v-icon size="x-large" />
        </v-btn>
        {{
          lastUpdate
            ?.toLocaleString('pt-BR', {
              day: '2-digit',
              month: '2-digit',
              year: 'numeric',
              hour: '2-digit',
              minute: '2-digit',
            })
            .replace(',', ' -')
        }}
      </div>
    </div>
  </PaperCard>
  <PaperCard class="mt-4">
    <div
      v-if="!!enrollmentByDateKeysSorted.length"
      class="horizontal-scroll-except-first-column"
    >
      <TableComponent>
        <template #head>
          <tr>
            <th
              v-for="item in tableHead"
              :key="item"
              :class="`text-white text-caption ${
                item !== 'Disciplina' ? 'text-center' : ''
              } text-uppercase`"
            >
              {{ item }}
            </th>
          </tr>
        </template>
        <template #body>
          <template v-for="date in enrollmentByDateKeysSorted" :key="date">
            <tr class="quad-header">
              <td
                style="
                  position: sticky;
                  left: 0;
                  background-color: rgb(var(--v-theme-appbar));
                  z-index: 1;
                "
                colspan="1"
                class="text-left"
              >
                {{ Number(date) % 10 }}
                de
                {{ Math.round(Number(date) / 10) }}
              </td>
              <td :colspan="tableHead.length - 1" />
            </tr>
            <tr v-for="item in enrollmentByDate?.[date]" :key="item._id">
              <td
                rowspan="1"
                colspan="1"
                style="
                  position: sticky;
                  left: 0;
                  z-index: 1;
                  background-color: rgb(var(--v-theme-appbar));
                "
              >
                {{ capitalizeName(item.disciplina) }}
              </td>
              <td rowspan="1" colspan="1" class="px-2" style="max-width: 200px">
                <div
                  :class="`text-next-light-gray text-caption d-flex align-center ${
                    capitalizeName(item.teoria?.name)
                      ? 'justify-left'
                      : 'justify-center'
                  }`"
                >
                  <v-btn
                    v-if="item.teoria?.name"
                    flat
                    variant="text"
                    icon="mdi-message-draw"
                    class="text-subtitle-2"
                    size="x-small"
                    @click="handleOpenDialog(item, 'teoria')"
                  >
                    <v-icon
                      :color="
                        item.comments?.includes('teoria')
                          ? 'ufabcnext-green'
                          : ''
                      "
                    />
                  </v-btn>
                  <span class="text-text">{{
                    capitalizeName(item.teoria?.name) || '-'
                  }}</span>
                </div>
              </td>
              <td rowspan="1" colspan="1" class="px-2" style="max-width: 200px">
                <div
                  :class="`text-next-light-gray text-truncate text-caption d-flex align-center ${
                    capitalizeName(item.pratica?.name)
                      ? 'justify-left'
                      : 'justify-center'
                  }`"
                >
                  <v-btn
                    v-if="capitalizeName(item.pratica?.name)"
                    flat
                    variant="text"
                    icon="mdi-message-draw"
                    class="text-subtitle-2"
                    size="x-small"
                    @click="handleOpenDialog(item, 'pratica')"
                  >
                    <v-icon
                      :color="hasCommented(item) ? 'ufabcnext-green' : ''"
                    />
                  </v-btn>
                  <span class="text-text">{{
                    capitalizeName(item.pratica?.name) || '-'
                  }}</span>
                </div>
              </td>
              <td
                rowspan="1"
                colspan="1"
                class="font-weight-bold text-body-1"
                :style="`color: ${conceptsColor[item.conceito]}`"
              >
                {{ item.conceito }}
              </td>
              <td>{{ item.creditos }}</td>
            </tr>
          </template>
        </template>
      </TableComponent>
    </div>
    <div
      v-else-if="!isPendingEnrollments"
      class="mt-5 d-flex justify-center align-center flex-column"
    >
      <h2 class="mb-4">
        Parece que não encontramos os dados do seu histórico :( <br />
        É necessário instalar a
        <a :href="extensionURL" target="_blank" class="text-decoration-none"
          >extensão</a
        >
        e acessar a tela de Consultar Minhas Notas no
        <a :href="studentRecordURL" target="_blank" class="text-decoration-none"
          >Sigaa.</a
        >
      </h2>
      <img
        src="@/assets/missing_history.svg"
        width="500"
        height="400"
        alt="Histórico não encontrado"
      />
      <div class="upload-fallback mt-6">
        <h3 class="mb-2">Ou envie o PDF do seu histórico direto por aqui</h3>
        <p class="text-next-light-gray mb-4">
          Use esta opção caso o Sigaa ou a extensão estejam fora do ar. Baixe o
          histórico no
          <a :href="studentRecordURL" target="_blank">Sigaa</a>
          e envie o PDF abaixo.
        </p>
        <v-file-upload
          :key="fileUploadKey"
          v-model="historyFile"
          density="comfortable"
          show-size
          title="Envie o PDF do histórico"
          clearable
          accept="application/pdf"
          :disabled="isPendingUpload"
        />
        <v-btn
          class="mt-4"
          color="primary"
          :loading="isPendingUpload"
          :disabled="!historyFile"
          @click="handleUploadHistory"
        >
          Enviar histórico
        </v-btn>
      </div>
    </div>
    <CenteredLoading v-if="isPendingEnrollments" />
  </PaperCard>
</template>

<script setup lang="ts">
import type { Concept, Enrollment, RequestError } from '@next/services';
import { Enrollments, History, Users } from '@next/services';
import { useMutation, useQuery, useQueryClient } from '@tanstack/vue-query';
import type { AxiosError } from 'axios';
import { ElMessage } from 'element-plus';
import { computed, nextTick, ref } from 'vue';

import { CenteredLoading } from '@/components/ui/CenteredLoading';
import { FeedbackAlert } from '@/components/ui/FeedbackAlert';
import { PaperCard } from '@/components/ui/PaperCard';
import { TableComponent } from '@/features/history/components/TableComponent';
import { ReviewDialog } from '@/features/reviews/components/ReviewDialog';
import { capitalizeName } from '@/utils/capitalizeName';
import { conceptsColor, extensionURL, studentRecordURL } from '@/utils/consts';
import { checkEAD, formatSeason } from '@/utils/season';

const showDialog = ref(false);
const selectedEnrollment = ref<Enrollment>();

const tags = ref<string[]>([]);
const handleOpenDialog = (
  enrollment: Enrollment,
  type: 'teoria' | 'pratica'
) => {
  const processedEnrollment: Enrollment = {
    ...enrollment,
    [type]: enrollment[type],
  };
  selectedEnrollment.value = processedEnrollment;

  const isEAD =
    enrollment.year &&
    enrollment.quad &&
    checkEAD(enrollment.year, enrollment.quad);

  tags.value = [
    enrollment.pratica?._id === enrollment.teoria?._id
      ? 'teoria e prática'
      : type === 'pratica'
        ? 'prática'
        : 'teoria',
    formatSeason(processedEnrollment.year + ':' + processedEnrollment.quad),
    isEAD && 'EAD',
  ].filter(Boolean) as string[];

  showDialog.value = true;
};

const tableHead = [
  'Disciplina',
  'Professor de Teoria',
  'Professor de Prática',
  'Conceito',
  'Créditos',
];

const extensionDialog = ref(false);

const handleCloseExtensionDialog = () => {
  extensionDialog.value = false;
};

const handleOpenExtensionDialog = () => {
  extensionDialog.value = true;
};

const subjectConceptClass = {
  A: 'gray',
  B: 'gray',
  C: 'gray',
  D: 'gray',
  O: 'error',
  F: 'error',
  E: 'error',
  I: 'error',
} satisfies Record<Concept, string>;

const {
  data: enrollments,
  isPending: isPendingEnrollments,
  isError: isErrorEnrollments,
} = useQuery({
  queryKey: ['enrollments', 'list'],
  queryFn: Enrollments.list,
});

const { data: user, isError: isErrorUser } = useQuery({
  queryKey: ['users', 'info'],
  queryFn: Users.info,
});

const enrollmentByDate = computed(() => {
  const enrollmentCopy = enrollments.value?.slice();
  return enrollmentCopy?.reduce(
    (acc, enroll) => {
      const date = enroll.quad + enroll.year * 10;
      if (!acc[date]) {
        acc[date] = [];
      }
      acc[date].push(enroll);
      return acc;
    },
    {} as Record<string, Enrollment[]>
  );
});

const hasCommented = (item: Enrollment) =>
  item.comments?.includes('pratica') ||
  (item.pratica?._id === item.teoria?._id && item.comments?.includes('teoria'));

const enrollmentByDateKeysSorted = computed(() =>
  Object.keys(enrollmentByDate.value || {}).sort()
);

const lastUpdate = computed(() => {
  const date = enrollments.value?.[0]?.updatedAt;
  return date && new Date(date);
});

const HISTORY_DOCUMENT_MAX_BYTES = 10 * 1024 * 1024;
const historyFile = ref<File>();
const fileUploadKey = ref(0);
const queryClient = useQueryClient();

const { mutate: uploadHistory, isPending: isPendingUpload } = useMutation({
  mutationFn: History.uploadDocument,
  onSuccess: () => {
    historyFile.value = undefined;
    nextTick(() => {
      fileUploadKey.value += 1;
    });
    queryClient.invalidateQueries({ queryKey: ['enrollments', 'list'] });
    ElMessage({
      message:
        'Histórico enviado! Estamos processando, ele aparece aqui em alguns minutos.',
      type: 'success',
      showClose: true,
    });
  },
  onError: (error: AxiosError<RequestError>) => {
    ElMessage({
      message:
        error.response?.data.translatedDescription ??
        error.response?.data.message ??
        'Não foi possível enviar o histórico. Tente novamente mais tarde.',
      type: 'error',
      showClose: true,
    });
  },
});

const handleUploadHistory = () => {
  if (!historyFile.value) {
    return;
  }
  if (historyFile.value.size > HISTORY_DOCUMENT_MAX_BYTES) {
    ElMessage({
      message: 'O PDF do histórico precisa ter no máximo 10 MB.',
      type: 'error',
      showClose: true,
    });
    return;
  }
  uploadHistory(historyFile.value);
};
</script>
<style scoped lang="scss">
.quad-header {
  pointer-events: none;
}

.chip-wrapper {
  display: flex;
  flex-wrap: wrap;
  gap: 1rem;
}

.chip {
  min-height: 48px;
  border-radius: 4px;
  background-color: rgb(var(--v-theme-appbar));
  display: -webkit-box;
  display: -ms-flexbox;
  display: flex;
  -webkit-box-align: center;
  -ms-flex-align: center;
  align-items: center;
  padding-left: 12px;
  column-gap: 8px;
  padding-right: 8px;
  font-size: 18px;
  font-weight: 400;
  color: rgb(var(--v-theme-on-surface));

  & button {
    width: var(--v-btn-width);
    height: var(--v-btn-height);
  }

  & i {
    font-size: 20px;
  }

  & span {
    font-size: 16px;
  }
}
</style>
