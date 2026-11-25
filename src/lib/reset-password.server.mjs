import { randomBytes, randomUUID } from "node:crypto";

export function passwordSementara() {
  return `Aa1!${randomBytes(24).toString("base64url")}`;
}

export function dataResetPassword(password) {
  return { password, app_metadata: { katar_reset: randomUUID() } };
}
