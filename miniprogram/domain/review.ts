/**
 * 课程评价页的纯判定逻辑。
 *
 * 本文件不 import 任何 wx API，所有判定都能在 Node 环境下直接单测；
 * 页面只负责把结果渲染出来，规则一旦改动必然有对应用例变红。
 */

import type { ReviewState } from "./types";

/** 文字评价的字数上限（需求：文字评价 ≤300 字）。 */
export const MAX_TEXT_LENGTH = 300;

/** 预设短语最多可选项数（需求：预设短语多选，最多 5 个）。 */
export const MAX_PRESET_TAGS = 5;

/** 提交后允许修改的时间窗：24 小时（需求：24 小时内可修改一次）。 */
export const MODIFY_WINDOW_MS = 24 * 60 * 60 * 1000;

/** 文字输入上限判定的结果。 */
export interface TextLimitResult {
  /** 实际被接受的文本（超限时为前 limit 个字）。 */
  value: string;
  /** 实际字数（超限时为 limit）。 */
  count: number;
  /** 本次输入是否因为超限被拦截。 */
  rejected: boolean;
  /** 被拦截掉的字数。 */
  rejectedChars: number;
}

/** 预设短语勾选结果。 */
export interface PresetToggleResult {
  /** 勾选后的短语 id 列表。 */
  selected: string[];
  /** 本次操作是否被上限拦截。 */
  rejected: boolean;
  /** 拦截原因（可展示给用户）。 */
  reason: string;
}

/** 提交按钮是否可点的判定入参。 */
export interface SubmitGuardInput {
  /** 总体评分（5 星必选），0 表示未选。 */
  overallRating: number;
  /** 是否正在提交。 */
  submitting: boolean;
  /** 页面当前状态。 */
  state: ReviewState;
}

/**
 * 统计文本字数：按 Unicode 码点计数，中文与英文都算 1 个字，emoji 不被拆成两个。
 */
export function countTextChars(text: string): number {
  return Array.from(text).length;
}

/**
 * 文字评价上限判定（AC2 的唯一规则来源）。
 *
 * 超过 limit 个字时：接受前 limit 个字，rejected=true，rejectedChars 给出被拦掉的字数。
 * 页面据此把超出部分弹回并提示用户，让「拦住了」是可见的，而不是静默截断。
 */
export function applyTextLimit(input: string, limit: number = MAX_TEXT_LENGTH): TextLimitResult {
  const chars = Array.from(input);
  if (chars.length <= limit) {
    return { value: input, count: chars.length, rejected: false, rejectedChars: 0 };
  }
  return {
    value: chars.slice(0, limit).join(""),
    count: limit,
    rejected: true,
    rejectedChars: chars.length - limit,
  };
}

/**
 * 预设短语勾选/取消（最多 5 个）。
 * 已勾选的短语再次点击即取消；勾选第 6 个时整次操作被拦截并返回原因。
 */
export function togglePresetTag(
  selected: string[],
  tagId: string,
  max: number = MAX_PRESET_TAGS
): PresetToggleResult {
  if (selected.indexOf(tagId) >= 0) {
    return {
      selected: selected.filter((id) => id !== tagId),
      rejected: false,
      reason: "",
    };
  }
  if (selected.length >= max) {
    return {
      selected: selected.slice(),
      rejected: true,
      reason: `最多只能选择 ${max} 个预设短语`,
    };
  }
  return { selected: selected.concat([tagId]), rejected: false, reason: "" };
}

/**
 * 评价页三态判定（AC3 的唯一规则来源）。
 *
 * 1) 评价窗口已关闭 → closed（页面显示「评价已截止」）；
 * 2) 已提交且距提交超过 24 小时 → readonly（只读展示）；
 * 3) 其余情况 → editable（可修改：首次评价，或 24 小时内的修改机会）。
 */
export function resolveReviewState(input: {
  now: number;
  windowClosesAt: number | null;
  submittedAt: number | null;
}): ReviewState {
  const { now, windowClosesAt, submittedAt } = input;
  if (windowClosesAt !== null && now > windowClosesAt) {
    return "closed";
  }
  if (submittedAt !== null && now - submittedAt > MODIFY_WINDOW_MS) {
    return "readonly";
  }
  return "editable";
}

/**
 * 可修改截止时间：提交后 24 小时。还没提交过则返回 null。
 */
export function resolveModifyDeadline(submittedAt: number | null): number | null {
  if (submittedAt === null) {
    return null;
  }
  return submittedAt + MODIFY_WINDOW_MS;
}

/**
 * 提交按钮是否可点（AC1 的唯一规则来源）。
 * 总体评分未选（<=0）时必须不可点；提交中也不可点；非 editable 状态不可点。
 */
export function isSubmitEnabled(input: SubmitGuardInput): boolean {
  if (input.submitting) {
    return false;
  }
  if (input.state !== "editable") {
    return false;
  }
  return input.overallRating > 0;
}

/**
 * 提交前的字段级校验，返回第一个错误文案；没有错误时返回空字符串。
 */
export function validateForSubmit(input: {
  overallRating: number;
  text: string;
  selectedTagIds: string[];
}): string {
  if (input.overallRating <= 0) {
    return "请先选择总体评分";
  }
  if (countTextChars(input.text) > MAX_TEXT_LENGTH) {
    return `文字评价最多 ${MAX_TEXT_LENGTH} 字`;
  }
  if (input.selectedTagIds.length > MAX_PRESET_TAGS) {
    return `预设短语最多选择 ${MAX_PRESET_TAGS} 个`;
  }
  return "";
}
