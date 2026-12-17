<template>
  <v-btn
    block
    variant="tonal"
    color="primary"
    prepend-icon="mdi-creation"
    class="text-body-2"
    :active="isActive"
    @click="toggle"
  >
    {{ isActive ? 'Fechar chat' : `Perguntar à IA sobre ${firstName}` }}
  </v-btn>
</template>

<script lang="ts" setup>
import { computed, onBeforeUnmount, watch } from 'vue';

import { useTeacherChatStore } from '@/stores/teacherChat';

const props = defineProps({
  teacherId: { required: true, type: String },
  teacherName: { default: '', type: String },
  subjectId: { default: '', type: String },
  subjectName: { default: '', type: String },
});

const chat = useTeacherChatStore();

const firstName = computed(
  () => props.teacherName.split(' ')[0] || 'este professor'
);

const context = computed(() => ({
  subjectId: props.subjectId,
  subjectName: props.subjectName,
  teacherId: props.teacherId,
  teacherName: props.teacherName,
}));

const isActive = computed(
  () => chat.isOpen && chat.teacherId === props.teacherId
);

function toggle() {
  if (isActive.value) {
    chat.close();
    return;
  }
  chat.open(context.value);
}

watch(context, (value) => {
  if (chat.isOpen) {
    chat.setContext(value);
  }
});

onBeforeUnmount(() => {
  chat.reset();
});
</script>
