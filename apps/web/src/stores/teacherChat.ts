import { defineStore } from 'pinia';

import { eventTracker } from '@/helpers/EventTracker';
import { WebEvent } from '@/helpers/WebEvent';
import { useAuthStore } from '@/stores/auth';

export const TEACHER_CHAT_PERMISSIONS = ['admin', 'teacher-chat'];

export type TeacherChatContext = {
  teacherId: string;
  teacherName: string;
  subjectId: string;
  subjectName: string;
};

type TeacherChatState = TeacherChatContext & {
  isOpen: boolean;
};

const emptyContext: TeacherChatContext = {
  subjectId: '',
  subjectName: '',
  teacherId: '',
  teacherName: '',
};

export const useTeacherChatStore = defineStore('teacherChat', {
  state: (): TeacherChatState => ({ ...emptyContext, isOpen: false }),
  getters: {
    isAllowed: () =>
      (useAuthStore().user?.permissions ?? []).some((permission) =>
        TEACHER_CHAT_PERMISSIONS.includes(permission)
      ),
  },
  actions: {
    open(context: TeacherChatContext) {
      this.setContext(context);
      this.isOpen = true;
      eventTracker.track(WebEvent.TEACHER_CHAT_OPENED, {
        hasSubject: Boolean(context.subjectId),
        teacherId: context.teacherId,
      });
    },
    close() {
      if (!this.isOpen) {
        return;
      }
      this.isOpen = false;
      eventTracker.track(WebEvent.TEACHER_CHAT_CLOSED, {
        teacherId: this.teacherId,
      });
    },
    setContext(context: TeacherChatContext) {
      Object.assign(this, context);
    },
    reset() {
      Object.assign(this, emptyContext);
      this.isOpen = false;
    },
  },
});
