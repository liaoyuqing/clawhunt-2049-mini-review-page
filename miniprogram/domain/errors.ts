/**
 * 评价接口的错误码 → 页面展示文案。
 * 需求：接口错误按错误码显示文案（例如 ACAD_REVIEW_WINDOW_CLOSED 显示「评价已截止」）。
 */

export const REVIEW_ERROR_MESSAGES: Record<string, string> = {
  ACAD_REVIEW_WINDOW_CLOSED: "评价已截止",
  ACAD_REVIEW_ALREADY_SUBMITTED: "你已提交过评价，本次修改机会已用完",
  ACAD_REVIEW_MODIFY_EXPIRED: "已超过 24 小时修改时限，当前评价为只读",
  ACAD_REVIEW_NOT_FOUND: "评价记录不存在或已失效",
  ACAD_REVIEW_FORBIDDEN: "你没有权限评价该课程",
  ACAD_REVIEW_RATE_INVALID: "评分不合法，请重新选择",
  ACAD_REVIEW_TEXT_TOO_LONG: "文字评价最多 300 字",
  ACAD_REVIEW_TAG_LIMIT: "预设短语最多选择 5 个",
  ACAD_REVIEW_NETWORK_ERROR: "网络异常，请稍后重试",
};

/** 未知错误码的兜底文案。 */
export const DEFAULT_ERROR_MESSAGE = "提交失败，请稍后重试";

/**
 * 按错误码取展示文案。未知错误码回落到通用文案，不把原始 code 抛给用户。
 */
export function resolveErrorMessage(code: string | null | undefined): string {
  if (!code) {
    return DEFAULT_ERROR_MESSAGE;
  }
  return REVIEW_ERROR_MESSAGES[code] ?? DEFAULT_ERROR_MESSAGE;
}

/** 评价窗口已关闭的错误码，页面据此切到 closed 态。 */
export const WINDOW_CLOSED_CODE = "ACAD_REVIEW_WINDOW_CLOSED";
