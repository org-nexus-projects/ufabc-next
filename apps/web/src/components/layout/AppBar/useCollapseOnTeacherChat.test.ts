import { createPinia, setActivePinia } from 'pinia';
import { nextTick, ref } from 'vue';

import { useTeacherChatStore } from '@/stores/teacherChat';

import { useCollapseOnTeacherChat } from './useCollapseOnTeacherChat';

const context = {
  subjectId: '',
  subjectName: '',
  teacherId: 'teacher-1',
  teacherName: 'Docente Fictício',
};

describe('useCollapseOnTeacherChat', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  test('collapses the navigation while the chat is open and restores it', async () => {
    const drawer = ref(true);
    useCollapseOnTeacherChat(drawer);
    const chat = useTeacherChatStore();

    chat.open(context);
    await nextTick();
    expect(drawer.value).toBe(false);

    chat.close();
    await nextTick();
    expect(drawer.value).toBe(true);
  });

  test('keeps a navigation the student had closed closed', async () => {
    const drawer = ref(false);
    useCollapseOnTeacherChat(drawer);
    const chat = useTeacherChatStore();

    chat.open(context);
    await nextTick();
    chat.close();
    await nextTick();
    expect(drawer.value).toBe(false);
  });
});
