import { createPinia, setActivePinia } from 'pinia';

import { useAuthStore } from '@/stores/auth';
import { useTeacherChatStore } from '@/stores/teacherChat';

function loginWith(permissions: string[]) {
  const auth = useAuthStore();
  auth.$patch({
    user: {
      _id: 'user-1',
      confirmed: true,
      email: 'aluno@aluno.ufabc.edu.br',
      permissions,
      ra: 11_111_111,
    } as never,
  });
}

describe('useTeacherChatStore', () => {
  beforeEach(() => {
    setActivePinia(createPinia());
  });

  test('allows students with the teacher-chat permission', () => {
    loginWith(['teacher-chat']);

    expect(useTeacherChatStore().isAllowed).toBe(true);
  });

  test('allows admins', () => {
    loginWith(['admin']);

    expect(useTeacherChatStore().isAllowed).toBe(true);
  });

  test('hides the chat from everyone else', () => {
    loginWith([]);

    expect(useTeacherChatStore().isAllowed).toBe(false);
  });

  test('hides the chat when logged out', () => {
    expect(useTeacherChatStore().isAllowed).toBe(false);
  });
});
