import { ReviewController, type ReviewControllerState } from "../../../domain/controller";
import { parseDevParams, type DevParams } from "../../../domain/dev-params";
import { MAX_PRESET_TAGS, MAX_TEXT_LENGTH } from "../../../domain/review";
import type { PresetPhrase, ReviewState } from "../../../domain/types";
import { getApi } from "../../../services/api";
import { getMockApi } from "../../../services/mock/api";
import type { ReviewSubmitPayload } from "../../../domain/types";

/** 演示用 reviewId：真实场景由「我的学习」的去评价按钮或订阅消息透传。 */
const DEFAULT_REVIEW_ID = "review-demo-2049";

/** 取证用的一条已提交评价（虚构内容）。 */
function DEMO_EXISTING_REVIEW(reviewId: string): ReviewSubmitPayload {
  return {
    reviewId,
    overallRating: 4,
    contentRating: 5,
    teacherRating: 4,
    organizationRating: 3,
    presetPhraseIds: ["p-content-organized", "p-teacher-clear"],
    text: "课程结构清晰，讲师的案例和我们正在推进的业务很接近，课后练习也做完了。",
    anonymous: false,
    isModify: true,
  };
}

/** 恰好 300 个字的演示文本。 */
function devLongText(): string {
  return (
    "讲师结合真实业务场景讲解供应链金融的授信逻辑，案例覆盖订单融资与应收账款质押两条主线，" +
    "课后练习按小组完成，助教当天给出反馈。课堂节奏合适，答疑环节留足了时间，组织方在场地与资料准备上也考虑周到。"
  ).repeat(4);
}

interface PageData extends ReviewControllerState {
  courseName: string;
  courseSession: string;
  selectedTagTexts: Array<{ id: string; text: string }>;
  submitEnabled: boolean;
}

Page({
  data: {
    loading: true,
    submitting: false,
    submitted: false,
    reviewState: "editable" as ReviewState,
    courseName: "",
    courseSession: "",
    presetPhrases: [] as PresetPhrase[],
    selectedTagIds: [] as string[],
    selectedTagTexts: [] as Array<{ id: string; text: string }>,
    overallRating: 0,
    contentRating: 0,
    teacherRating: 0,
    organizationRating: 0,
    text: "",
    textCounter: `0/${MAX_TEXT_LENGTH}`,
    textWarning: "",
    anonymous: false,
    notice: "",
    canEdit: false,
    hasSubmitted: false,
    isModify: false,
    modifyDeadline: null as number | null,
    submitEnabled: false,
  },

  controller: null as unknown as ReviewController,
  dev: null as unknown as DevParams,

  onLoad(query: Record<string, string | undefined>) {
    const dev = parseDevParams(query ? query.dev : "");
    this.dev = dev;
    const reviewId = (query && query.reviewId) || DEFAULT_REVIEW_ID;

    this.controller = new ReviewController({
      api: getApi(),
      onChange: (state) => this.applyState(state),
    });

    if (dev.errorCode) {
      getMockApi().forceNextError(dev.errorCode);
    }

    if (dev.seedSubmitted) {
      // 造「已提交」的上下文：readonly 用 25 小时前，其余用 90 分钟前。
      const submittedAt =
        dev.state === "readonly" ? Date.now() - 25 * 60 * 60 * 1000 : Date.now() - 90 * 60 * 1000;
      getMockApi().seed(reviewId, DEMO_EXISTING_REVIEW(reviewId), submittedAt);
    }

    this.controller.load(reviewId).then((state) => {
      this.applyDevOverrides(state, dev);
    });
  },

  /** 把 controller 状态写进页面 data（并补上派生字段）。 */
  applyState(state: ReviewControllerState) {
    const tagMap = new Map(state.presetPhrases.map((item) => [item.id, item.text]));
    const selectedTagTexts = state.selectedTagIds.map((id) => ({
      id,
      text: tagMap.get(id) ?? id,
    }));
    const patch: Partial<PageData> = {
      ...state,
      courseName: state.course ? state.course.name : "",
      courseSession: state.course ? state.course.session : "",
      selectedTagTexts,
      submitEnabled: this.controller ? this.controller.isSubmitEnabled() : false,
    };
    this.setData(patch as PageData);
  },

  /**
   * 联调入口参数的应用：只调用页面/controller 自己的方法，
   * 走的仍是同一套校验与渲染路径（不绕过任何判定）。
   */
  applyDevOverrides(state: ReviewControllerState, dev: DevParams) {
    if (dev.state) {
      this.applyForcedState(dev.state);
    }
    if (dev.rating > 0) {
      this.controller.setOverallRating(dev.rating);
    }
    if (dev.subRatings.content > 0) {
      this.controller.setSubRating("content", dev.subRatings.content);
    }
    if (dev.subRatings.teacher > 0) {
      this.controller.setSubRating("teacher", dev.subRatings.teacher);
    }
    if (dev.subRatings.organization > 0) {
      this.controller.setSubRating("organization", dev.subRatings.organization);
    }
    if (dev.tagCount > 0) {
      const phrases = state.presetPhrases;
      for (let i = 0; i < dev.tagCount && i < phrases.length; i += 1) {
        this.controller.toggleTag(phrases[i].id);
      }
    }
    if (dev.textMode === "full") {
      // 恰好 300 个字：走与用户输入完全相同的 setText 上限判定。
      this.controller.setText(devLongText().slice(0, MAX_TEXT_LENGTH));
    } else if (dev.textMode === "maxtext") {
      // 301 个字：第 301 个字必须被拦截，字数计数停在 300。
      this.controller.setText("字".repeat(MAX_TEXT_LENGTH + 1));
    }
    if (dev.anonymous) {
      this.controller.setAnonymous(true);
    }
    if (dev.submit) {
      setTimeout(() => {
        this.onSubmit();
      }, dev.submitDelayMs || 200);
    }
  },

  /** 强制落到指定状态：改写时间轴后重新跑同一套状态判定函数。 */
  applyForcedState(target: ReviewState) {
    const now = Date.now();
    const timeline = {
      windowClosesAt: now + 7 * 24 * 60 * 60 * 1000,
      submittedAt: null as number | null,
    };
    if (target === "closed") {
      timeline.windowClosesAt = now - 60 * 1000;
    } else if (target === "readonly") {
      timeline.submittedAt = now - 25 * 60 * 60 * 1000;
    }
    this.controller.setTimeline(timeline);
  },

  onOverallRateChange(event: { detail: { value: number } }) {
    this.controller.setOverallRating(event.detail.value);
  },

  onContentRateChange(event: { detail: { value: number } }) {
    this.controller.setSubRating("content", event.detail.value);
  },

  onTeacherRateChange(event: { detail: { value: number } }) {
    this.controller.setSubRating("teacher", event.detail.value);
  },

  onOrganizationRateChange(event: { detail: { value: number } }) {
    this.controller.setSubRating("organization", event.detail.value);
  },

  onTagChange(event: { detail: { value: string[] } }) {
    const incoming = event.detail.value ?? [];
    if (incoming.length > MAX_PRESET_TAGS) {
      // 超过 5 个：整次勾选被拦截，保持原有选择并提示。
      this.controller.rejectTagOverflow(incoming.length);
      return;
    }
    this.controller.setSelectedTags(incoming);
  },

  onTextChange(event: { detail: { value: string } }) {
    this.controller.setText(event.detail.value ?? "");
  },

  onAnonymousChange(event: { detail: { value: boolean } }) {
    this.controller.setAnonymous(Boolean(event.detail.value));
  },

  onSubmit() {
    this.controller.submit().then((result) => {
      if (result.ok) {
        wx.showToast({ title: "评价提交成功", icon: "success" });
      } else if (result.message) {
        wx.showToast({ title: result.message, icon: "none" });
      }
    });
  },
});
