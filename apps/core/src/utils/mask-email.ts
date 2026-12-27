const VISIBLE_LOGIN_CHARACTERS = 2;

export function maskEmail(email: string) {
  const [login, domain] = email.split('@');
  return `${login.slice(0, VISIBLE_LOGIN_CHARACTERS)}***@${domain}`;
}
