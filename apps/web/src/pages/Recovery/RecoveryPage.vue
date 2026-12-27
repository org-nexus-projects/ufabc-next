<script setup lang="ts">
import { Users } from '@next/services';
import { useMutation } from '@tanstack/vue-query';
import { toTypedSchema } from '@vee-validate/zod';
import { useField, useForm } from 'vee-validate';
import { ref } from 'vue';
import { useRouter } from 'vue-router';

import { recoverySchema } from '@/features/auth/validation/recoveryValidationSchema';

const router = useRouter();

const redirectToHome = () => (window.location.pathname = '/');

const validationSchema = toTypedSchema(recoverySchema as any);

const { handleSubmit, meta } = useForm({
  validationSchema,
});

const ra = useField<string>('ra.ra');
const raConfirm = useField('ra.confirm');

const recoveryStep = ref(0);

const { mutate: mutateRecover, isPending: isPendingSubmit } = useMutation({
  mutationFn: Users.recovery,
  onSuccess: () => {
    recoveryStep.value = 2;
  },
  onError: () => {
    recoveryStep.value = 1;
  },
});

const onSubmit = handleSubmit(({ ra }) => mutateRecover(ra.ra));
</script>

<template>
  <v-container>
    <v-row>
      <img
        style="max-width: 200px; height: auto"
        src="@/assets/logo.svg"
        alt="logo do UFABC Next"
      />
    </v-row>

    <v-row>
      <v-col cols="12" md="6">
        <img
          class="pa-6"
          src="@/assets/recovery.svg"
          style="width: 100%"
          alt="Imagem minimalista de dois estudantes"
        />
      </v-col>

      <v-col cols="12" md="6">
        <section v-if="recoveryStep === 0">
          <h1 style="font-size: 26px; font-weight: 700" class="mb-6">
            Criou uma conta no Next e não consegue acessar?
          </h1>
          <v-form @submit.prevent="onSubmit">
            <v-text-field
              v-model.trim="ra.value.value"
              label="Insira seu RA"
              variant="solo"
              class="mb-4 w-100"
              placeholder="11201911111"
              prepend-inner-icon="mdi-school"
              :error-messages="ra.errorMessage.value"
            />

            <v-text-field
              v-model.trim="raConfirm.value.value"
              label="Confirme seu RA"
              variant="solo"
              class="mb-4 w-100"
              placeholder="11201911111"
              prepend-inner-icon="mdi-school-outline"
              :error-messages="raConfirm.errorMessage.value"
            />

            <div class="d-flex">
              <v-btn
                :disabled="isPendingSubmit"
                class="mr-2"
                rounded
                size="large"
                @click="router.go(-1)"
              >
                <v-icon class="mr-1"> mdi-arrow-left </v-icon> Anterior
              </v-btn>
              <v-btn
                color="#4a90e2"
                type="submit"
                rounded
                size="large"
                :loading="isPendingSubmit"
                :disabled="!meta.valid"
              >
                Próximo <v-icon class="ml-1"> mdi-arrow-right </v-icon>
              </v-btn>
            </div>
          </v-form>
        </section>

        <section v-else-if="recoveryStep === 1">
          <h1 style="font-size: 26px; font-weight: 700" class="mb-4">
            Não foi possível recuperar sua conta 😔
          </h1>
          <p class="mb-4">Mas calma, nem tudo está perdido!</p>
          <div class="alert-wrapper">
            <p class="mb-4">
              O time do UFABC Next está trabalhando para resolver seu problema e
              continuar te ajudando na sua jornada pela UFABC.
            </p>
            <p class="mb-4">
              Envie uma DM para nosso
              <a
                href="https://www.instagram.com/ufabc_next/?hl=pt-br"
                target="_blank"
                >Instagram</a
              >
              e te atenderemos!
            </p>
            <p class="mb-4">
              Não esqueça de informar RA e e-mail institucional.
            </p>
            <p>
              Aproveite e conheça o projeto no
              <a
                href="https://github.com/ufabc-next/ufabc-next-web"
                target="_blank"
                >GitHub</a
              >, sua ajuda será bem-vinda!
            </p>
          </div>
        </section>

        <section v-else-if="recoveryStep === 2">
          <h1 style="font-size: 26px; font-weight: 700" class="mb-4">
            Confira seu email institucional
          </h1>
          <p class="mb-4">
            Se houver uma conta para este RA, você vai receber um link para
            recuperá-la.
            <a href="https://www.outlook.com/aluno.ufabc.edu.br" target="_blank"
              >Abrir email institucional</a
            >
          </p>

          <div class="alert-wrapper">
            <p class="mb-4">
              Caso você não tenha recebido o email de recuperação de conta,
              envie uma DM para nosso
              <a
                href="https://www.instagram.com/ufabc_next/?hl=pt-br"
                target="_blank"
                >Instagram</a
              >
              e te atenderemos!
            </p>
            <p class="mb-4">
              Não esqueça de informar seu RA e email institucional
            </p>
          </div>
        </section>

        <v-btn
          v-show="recoveryStep === 1"
          color="#4a90e2"
          class="mt-3"
          rounded
          size="large"
          @click="redirectToHome()"
        >
          Voltar para a home
        </v-btn>
      </v-col>
    </v-row>
  </v-container>
</template>

<style scoped>
p {
  font-size: 16px;
}

a {
  color: black;
  text-decoration: underline;
}

.alert-wrapper {
  background-color: #bbdefb;
  color: #1565c0;
  padding: 8px 16px;
  border-radius: 4px;
  overflow: hidden;
}
</style>
