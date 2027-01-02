import { defineExtensionMessaging } from '@webext-core/messaging';
import type { Browser } from 'wxt/browser';

type ProtocolMap = {
  getToken({
    action,
    pageURL,
  }: {
    action: 'getToken';
    pageURL: string;
  }): Browser.cookies.Cookie | null;
  getTokenMatricula({
    action,
    pageURL,
  }: {
    action: 'getTokenMatricula';
    pageURL: string;
  }): Browser.cookies.Cookie | null;
  getTokenMoodle({
    action,
    pageURL,
  }: {
    action: 'getTokenMoodle';
    pageURL: string;
  }): Browser.cookies.Cookie | null;
};

export const { sendMessage, onMessage } =
  defineExtensionMessaging<ProtocolMap>();
