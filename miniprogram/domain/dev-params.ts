/**
 * 联调入口参数解析。
 *
 * 模拟器里键盘输入不稳定，所以页面提供一组**公开**的查询参数用于造初始状态与取证。
 * 这些参数只调用页面自己的方法（填评分、选短语、提交），走的仍是同一套校验与渲染路径，
 * 不绕过任何判定逻辑。
 */

import type { ReviewState } from "./types";

export interface DevParams {
  /** 指定初始状态：editable / readonly / closed。 */
  state: ReviewState | null;
  /** 预填总体评分。 */
  rating: number;
  /** 预填分项评分：content / teacher / organization，0 表示不填。 */
  subRatings: { content: number; teacher: number; organization: number };
  /** 预填勾选的预设短语个数。 */
  tagCount: number;
  /** 预填文字长度模式：none / full / maxtext。 */
  textMode: "none" | "full" | "maxtext";
  /** 是否预置匿名开关。 */
  anonymous: boolean;
  /** 预置一条已提交评价，用于造「只读 / 已截止」的回填内容。 */
  seedSubmitted: boolean;
  /** 是否自动提交（走页面自身的 onSubmit）。 */
  submit: boolean;
  /** 模拟提交时的接口错误码。 */
  errorCode: string | null;
  /** 提交延迟毫秒数（用于观察 loading 态）。 */
  submitDelayMs: number;
}

const EMPTY: DevParams = {
  state: null,
  rating: 0,
  subRatings: { content: 0, teacher: 0, organization: 0 },
  tagCount: 0,
  textMode: "none",
  anonymous: false,
  seedSubmitted: false,
  submit: false,
  errorCode: null,
  submitDelayMs: 0,
};

function parseState(raw: string): ReviewState | null {
  if (raw === "editable" || raw === "readonly" || raw === "closed") {
    return raw;
  }
  return null;
}

/**
 * 解析 `dev` 查询串，逗号分隔，形如 `state:readonly,fill:maxtext,submit`。
 * 未知项忽略，不会抛错。
 */
export function parseDevParams(raw: string | undefined | null): DevParams {
  const params: DevParams = JSON.parse(JSON.stringify(EMPTY));
  if (!raw) {
    return params;
  }
  raw
    .split(",")
    .map((item) => item.trim())
    .filter((item) => item !== "")
    .forEach((item) => {
      // 分项评分用 "rate:content:5" 三段形式，其余用 "key:value" 两段形式。
      const segments = item.split(":");
      const key = segments.length >= 3 ? segments[0] + ":" + segments[1] : segments[0];
      const value = segments.length >= 3 ? segments[2] : segments.length === 2 ? segments[1] : "";
      if (key === "state") {
        params.state = parseState(value);
      } else if (key === "rating") {
        const n = Number(value);
        params.rating = Number.isFinite(n) ? n : 0;
      } else if (key === "rate:content") {
        params.subRatings.content = Number(value) || 0;
      } else if (key === "rate:teacher") {
        params.subRatings.teacher = Number(value) || 0;
      } else if (key === "rate:organization") {
        params.subRatings.organization = Number(value) || 0;
      } else if (key === "tags") {
        params.tagCount = Number(value) || 0;
      } else if (key === "text") {
        params.textMode = value === "full" || value === "maxtext" ? value : "none";
      } else if (key === "anonymous") {
        params.anonymous = value !== "false";
      } else if (key === "seed") {
        params.seedSubmitted = true;
      } else if (key === "submit") {
        params.submit = true;
      } else if (key === "error") {
        params.errorCode = value || null;
      } else if (key === "delay") {
        params.submitDelayMs = Number(value) || 0;
      }
    });
  return params;
}
