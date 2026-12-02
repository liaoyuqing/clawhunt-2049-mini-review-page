/**
 * 评价页控制器：把页面状态收敛成一个可单测的对象。
 *
 * 这一层不碰 wx，也不碰 setData：页面只负责把 `state` 渲染出去、把事件交给 controller。
 * 因此「提交按钮是否可点」「提交中是否 loading」「错误码如何展示」都能在 Node 下直接实测。
 */

import { resolveErrorMessage } from "./errors";
import {
  MAX_PRESET_TAGS,
  MAX_TEXT_LENGTH,
  MODIFY_WINDOW_MS,
  applyTextLimit,
  isSubmitEnabled,
  resolveReviewState,
  togglePresetTag,
  validateForSubmit,
} from "./review";
import type {
  CourseInfo,
  PresetPhrase,
  ReviewState,
  ReviewSubmitPayload,
} from "./types";
import type { ReviewApi } from "../services/types";

export interface ReviewControllerState {
  /** 加载中（首屏拉接口）。 */
  loading: boolean;
  /** 提交中（按钮 loading，禁止重复提交）。 */
  submitting: boolean;
  /** 已提交成功，展示成功页。 */
  submitted: boolean;
  /** 页面三态。 */
  reviewState: ReviewState;
  course: CourseInfo | null;
  presetPhrases: PresetPhrase[];
  overallRating: number;
  contentRating: number;
  teacherRating: number;
  organizationRating: number;
  selectedTagIds: string[];
  text: string;
  /** 字数计数展示文本，形如 "12/300"。 */
  textCounter: string;
  anonymous: boolean;
  /** 顶部提示文案（错误码映射结果）。 */
  notice: string;
  /** 文字输入被拦截时的提示。 */
  textWarning: string;
  /** 可否修改（24 小时内且状态为 editable）。 */
  canEdit: boolean;
  /** 是否已提交过（用于「修改评价」文案）。 */
  hasSubmitted: boolean;
  /** 是否是 24 小时内的修改（提交时带 isModify=true）。 */
  isModify: boolean;
  /** 修改截止时间戳，null 表示无。 */
  modifyDeadline: number | null;
  /** 评价窗口关闭时间戳，null 表示不设窗口。 */
  windowClosesAt: number | null;
  /** 已提交时间戳，null 表示还没提交过。 */
  submittedAt: number | null;
}

export interface ReviewControllerOptions {
  api: ReviewApi;
  now?: () => number;
  /** 状态变化回调（页面里接 setData）。 */
  onChange?: (state: ReviewControllerState) => void;
}

function initialState(): ReviewControllerState {
  return {
    loading: true,
    submitting: false,
    submitted: false,
    reviewState: "editable",
    course: null,
    presetPhrases: [],
    overallRating: 0,
    contentRating: 0,
    teacherRating: 0,
    organizationRating: 0,
    selectedTagIds: [],
    text: "",
    textCounter: `0/${MAX_TEXT_LENGTH}`,
    anonymous: false,
    notice: "",
    textWarning: "",
    canEdit: false,
    hasSubmitted: false,
    isModify: false,
    modifyDeadline: null,
    windowClosesAt: null,
    submittedAt: null,
  };
}

export class ReviewController {
  private api: ReviewApi;
  private now: () => number;
  private onChange: (state: ReviewControllerState) => void;
  private state: ReviewControllerState = initialState();
  private reviewId = "";

  constructor(options: ReviewControllerOptions) {
    this.api = options.api;
    this.now = options.now ?? (() => Date.now());
    this.onChange = options.onChange ?? (() => undefined);
  }

  getState(): ReviewControllerState {
    return this.state;
  }

  private patch(partial: Partial<ReviewControllerState>): void {
    this.state = { ...this.state, ...partial };
    this.onChange(this.state);
  }

  /** 首屏加载：拉评价上下文与预设短语，并按当前时间算出页面三态。 */
  async load(reviewId: string): Promise<ReviewControllerState> {
    this.reviewId = reviewId;
    this.patch({ loading: true, notice: "" });
    try {
      const [context, phrases] = await Promise.all([
        this.api.getContext(reviewId),
        this.api.getPresetPhrases(),
      ]);
      const now = this.now();
      const reviewState = resolveReviewState({
        now,
        windowClosesAt: context.windowClosesAt,
        submittedAt: context.submittedAt,
      });
      const existing = context.existing;
      const text = existing ? existing.text : "";
      this.patch({
        loading: false,
        reviewState,
        course: context.course,
        presetPhrases: phrases,
        overallRating: existing ? existing.overallRating : 0,
        contentRating: existing ? existing.contentRating : 0,
        teacherRating: existing ? existing.teacherRating : 0,
        organizationRating: existing ? existing.organizationRating : 0,
        selectedTagIds: existing ? existing.presetPhraseIds.slice() : [],
        text,
        textCounter: `${Array.from(text).length}/${MAX_TEXT_LENGTH}`,
        anonymous: existing ? existing.anonymous : false,
        hasSubmitted: existing !== null,
        isModify: existing !== null,
        canEdit: reviewState === "editable",
        modifyDeadline: context.submittedAt === null ? null : context.submittedAt + MODIFY_WINDOW_MS,
        windowClosesAt: context.windowClosesAt,
        submittedAt: context.submittedAt,
      });
    } catch (err) {
      const code = (err as { code?: string }).code;
      this.patch({ loading: false, notice: resolveErrorMessage(code) });
    }
    return this.state;
  }

  /** 总体评分变更（AC1 的必选项）。 */
  setOverallRating(value: number): void {
    if (this.state.reviewState !== "editable") {
      return;
    }
    this.patch({ overallRating: value, notice: "" });
  }

  /** 分项评分变更（可选，留空不影响提交）。 */
  setSubRating(kind: "content" | "teacher" | "organization", value: number): void {
    if (this.state.reviewState !== "editable") {
      return;
    }
    const key =
      kind === "content" ? "contentRating" : kind === "teacher" ? "teacherRating" : "organizationRating";
    this.patch({ [key]: value } as Partial<ReviewControllerState>);
  }

  /** 预设短语勾选/取消（最多 5 个）。 */
  toggleTag(tagId: string): void {
    if (this.state.reviewState !== "editable") {
      return;
    }
    const result = togglePresetTag(this.state.selectedTagIds, tagId, MAX_PRESET_TAGS);
    this.patch({
      selectedTagIds: result.selected,
      notice: result.rejected ? result.reason : "",
    });
  }

  /** 文字输入（AC2：超过 300 字拦截并提示）。 */
  setText(input: string): void {
    if (this.state.reviewState !== "editable") {
      return;
    }
    const limited = applyTextLimit(input, MAX_TEXT_LENGTH);
    this.patch({
      text: limited.value,
      textCounter: `${limited.count}/${MAX_TEXT_LENGTH}`,
      textWarning: limited.rejected ? `最多 ${MAX_TEXT_LENGTH} 字，已拦截 ${limited.rejectedChars} 个字` : "",
    });
  }

  /** 匿名开关。 */
  setAnonymous(value: boolean): void {
    if (this.state.reviewState !== "editable") {
      return;
    }
    this.patch({ anonymous: value });
  }

  /** 提交按钮是否可点（AC1）。 */
  isSubmitEnabled(): boolean {
    return isSubmitEnabled({
      overallRating: this.state.overallRating,
      submitting: this.state.submitting,
      state: this.state.reviewState,
    });
  }

  /**
   * 直接设置预设短语选择（来自 t-checkbox-group 的 change 事件）。
   * 超过上限时整次勾选被拒绝，保持原选择。
   */
  setSelectedTags(tagIds: string[]): void {
    if (this.state.reviewState !== "editable") {
      return;
    }
    if (tagIds.length > MAX_PRESET_TAGS) {
      this.rejectTagOverflow(tagIds.length);
      return;
    }
    this.patch({ selectedTagIds: tagIds.slice(), notice: "" });
  }

  /** 预设短语超限：保留原有选择并给出提示（AC 的最多 5 个）。 */
  rejectTagOverflow(count: number): void {
    this.patch({
      notice: `最多只能选择 ${MAX_PRESET_TAGS} 个预设短语`,
    });
    void count;
  }

  /**
   * 直接设置时间轴（联调取证用），然后走同一套状态判定函数重算三态。
   * 页面不另写一份状态判断逻辑。
   */
  setTimeline(input: { windowClosesAt: number | null; submittedAt: number | null }): void {
    const now = this.now();
    const reviewState = resolveReviewState({
      now,
      windowClosesAt: input.windowClosesAt,
      submittedAt: input.submittedAt,
    });
    this.patch({
      windowClosesAt: input.windowClosesAt,
      submittedAt: input.submittedAt,
      reviewState,
      canEdit: reviewState === "editable",
      hasSubmitted: input.submittedAt !== null,
      isModify: input.submittedAt !== null,
      modifyDeadline:
        input.submittedAt === null ? null : input.submittedAt + MODIFY_WINDOW_MS,
    });
  }

  /** 构造提交入参。 */
  buildPayload(): ReviewSubmitPayload {
    return {
      reviewId: this.reviewId,
      overallRating: this.state.overallRating,
      contentRating: this.state.contentRating,
      teacherRating: this.state.teacherRating,
      organizationRating: this.state.organizationRating,
      presetPhraseIds: this.state.selectedTagIds.slice(),
      text: this.state.text,
      anonymous: this.state.anonymous,
      isModify: this.state.isModify,
    };
  }

  /**
   * 提交。
   * 1. 字段校验不通过 → 记 notice 并返回，不发请求；
   * 2. 已在提交中 → 直接返回，避免重复提交；
   * 3. 成功 → 切到成功页；
   * 4. 失败 → 按错误码映射文案展示。
   */
  async submit(): Promise<{ ok: boolean; code: string | null; message: string }> {
    if (this.state.submitting) {
      return { ok: false, code: null, message: "" };
    }
    const invalid = validateForSubmit({
      overallRating: this.state.overallRating,
      text: this.state.text,
      selectedTagIds: this.state.selectedTagIds,
    });
    if (invalid) {
      this.patch({ notice: invalid });
      return { ok: false, code: null, message: invalid };
    }
    this.patch({ submitting: true, notice: "" });
    try {
      await this.api.submit(this.buildPayload());
      this.patch({ submitting: false, submitted: true, hasSubmitted: true });
      return { ok: true, code: null, message: "" };
    } catch (err) {
      const code = (err as { code?: string }).code ?? null;
      const message = resolveErrorMessage(code);
      this.patch({ submitting: false, notice: message });
      return { ok: false, code, message };
    }
  }
}
