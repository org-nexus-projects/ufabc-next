import { watch, type Ref } from 'vue';

import { useTeacherChatStore } from '@/stores/teacherChat';

export function useCollapseOnTeacherChat(drawer: Ref<boolean>) {
  const teacherChat = useTeacherChatStore();
  let drawerBeforeChat: boolean | null = null;

  watch(
    () => teacherChat.isOpen,
    (isOpen) => {
      if (isOpen) {
        drawerBeforeChat = drawer.value;
        drawer.value = false;
        return;
      }
      if (drawerBeforeChat !== null) {
        drawer.value = drawerBeforeChat;
        drawerBeforeChat = null;
      }
    }
  );
}
