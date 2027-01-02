import type { ApiError } from "../api";
const messages: Record<string, string> = {
  EMAIL_TAKEN: "该邮箱已注册，请直接登录。",
  INVALID_CREDENTIALS: "邮箱或密码不正确。",
  SESSION_EXPIRED: "登录已过期，请重新登录。",
  INVALID_PASSWORD: "当前密码不正确。",
  PASSWORD_UNCHANGED: "新密码需要与临时密码不同。",
};
export function accountError(error: ApiError) {
  return messages[error.code] ?? error.message;
}
