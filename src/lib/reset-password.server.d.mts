export function passwordSementara(): string;

export function dataResetPassword(password: string): {
  password: string;
  app_metadata: { katar_reset: string };
};
