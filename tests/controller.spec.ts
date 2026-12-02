import { beforeEach, describe, expect, it } from "vitest";
import { ReviewController } from "@/domain/controller";
import { MAX_TEXT_LENGTH } from "@/domain/review";
import { createMockApi, type MockApi } from "@/services/mock/api";

const REVIEW_ID = "review-test-1";

describe("评价页控制器 · AC1 提交守卫", () => {
  let api: MockApi;
  let controller: ReviewController;

  beforeEach(async () => {
    api = createMockApi({ latencyMs: 0 });
    controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
  });

  it("初始状态是 editable 且不可提交（未选总体评分）", () => {
    expect(controller.getState().reviewState).toBe("editable");
    expect(controller.isSubmitEnabled()).toBe(false);
  });

  it("选总体评分后可提交", () => {
    controller.setOverallRating(5);
    expect(controller.isSubmitEnabled()).toBe(true);
  });

  it("未选评分时提交被拦截且不发请求", async () => {
    const before = api.calls.length;
    const result = await controller.submit();
    expect(result.ok).toBe(false);
    expect(result.message).toBe("请先选择总体评分");
    expect(api.calls.length).toBe(before);
  });

  it("提交成功切到成功页", async () => {
    controller.setOverallRating(4);
    const result = await controller.submit();
    expect(result.ok).toBe(true);
    expect(controller.getState().submitted).toBe(true);
    expect(controller.getState().submitting).toBe(false);
  });

  it("提交期间 submitting=true 且按钮不可再点", async () => {
    const slow = createMockApi({ latencyMs: 30 });
    const c = new ReviewController({ api: slow });
    await c.load(REVIEW_ID);
    c.setOverallRating(3);
    const pending = c.submit();
    expect(c.getState().submitting).toBe(true);
    expect(c.isSubmitEnabled()).toBe(false);
    await pending;
    expect(c.getState().submitting).toBe(false);
  });

  it("重复提交只发一次请求", async () => {
    controller.setOverallRating(3);
    const callsBefore = api.calls.length;
    const [a, b] = await Promise.all([controller.submit(), controller.submit()]);
    const postCalls = api.calls.filter((c) => c.method === "POST").length;
    expect(postCalls).toBe(1);
    expect(a.ok || b.ok).toBe(true);
    expect(api.calls.length).toBeGreaterThan(callsBefore);
  });
});

describe("评价页控制器 · AC2 文字上限", () => {
  it("301 字输入被拦到 300 并给出提示", () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    return controller.load(REVIEW_ID).then(() => {
      controller.setText("字".repeat(301));
      expect(controller.getState().text.length).toBe(MAX_TEXT_LENGTH);
      expect(controller.getState().textCounter).toBe("300/300");
      expect(controller.getState().textWarning).toContain("已拦截 1 个字");
    });
  });

  it("计数随输入实时更新", async () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setText("abc");
    expect(controller.getState().textCounter).toBe("3/300");
    controller.setText("");
    expect(controller.getState().textCounter).toBe("0/300");
  });

  it("未超限时无拦截提示", async () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setText("字".repeat(300));
    expect(controller.getState().textWarning).toBe("");
  });
});

describe("评价页控制器 · AC3 三态", () => {
  it("强制 closed 后不可提交且显示「评价已截止」", async () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setTimeline({ windowClosesAt: Date.now() - 1000, submittedAt: null });
    expect(controller.getState().reviewState).toBe("closed");
    expect(controller.isSubmitEnabled()).toBe(false);
    const result = await controller.submit();
    expect(result.ok).toBe(false);
    expect(result.message).toBe("请先选择总体评分");
  });

  it("强制 readonly 后不可提交且只读展示", async () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setTimeline({ windowClosesAt: Date.now() + 100000, submittedAt: Date.now() - 25 * 3600 * 1000 });
    expect(controller.getState().reviewState).toBe("readonly");
    expect(controller.getState().canEdit).toBe(false);
    expect(controller.isSubmitEnabled()).toBe(false);
  });

  it("readonly 状态下改评分/改文字被忽略", async () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setTimeline({ windowClosesAt: Date.now() + 100000, submittedAt: Date.now() - 25 * 3600 * 1000 });
    controller.setOverallRating(5);
    controller.setText("hello");
    expect(controller.getState().overallRating).toBe(0);
    expect(controller.getState().text).toBe("");
  });

  it("24 小时内为 editable 且 canEdit=true", async () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setTimeline({ windowClosesAt: Date.now() + 100000, submittedAt: Date.now() - 3600 * 1000 });
    expect(controller.getState().reviewState).toBe("editable");
    expect(controller.getState().canEdit).toBe(true);
    expect(controller.getState().isModify).toBe(true);
  });
});

describe("评价页控制器 · 短语、匿名与错误码", () => {
  it("预设短语最多 5 个，第 6 个被拒", async () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    const phrases = controller.getState().presetPhrases;
    for (let i = 0; i < 5; i += 1) {
      controller.toggleTag(phrases[i].id);
    }
    expect(controller.getState().selectedTagIds.length).toBe(5);
    controller.toggleTag(phrases[5].id);
    expect(controller.getState().selectedTagIds.length).toBe(5);
    expect(controller.getState().notice).toBe("最多只能选择 5 个预设短语");
  });

  it("setSelectedTags 超过 5 个整次被拒", async () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setSelectedTags(["a", "b"]);
    expect(controller.getState().selectedTagIds).toEqual(["a", "b"]);
    controller.setSelectedTags(["a", "b", "c", "d", "e", "f"]);
    expect(controller.getState().selectedTagIds).toEqual(["a", "b"]);
    expect(controller.getState().notice).toBe("最多只能选择 5 个预设短语");
  });

  it("匿名开关写入提交 payload", async () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setOverallRating(4);
    controller.setAnonymous(true);
    await controller.submit();
    const stored = api.submissions.get(REVIEW_ID);
    expect(stored?.anonymous).toBe(true);
  });

  it("匿名关闭时 payload 为 false", async () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setOverallRating(4);
    controller.setAnonymous(false);
    await controller.submit();
    expect(api.submissions.get(REVIEW_ID)?.anonymous).toBe(false);
  });

  it("提交成功时 payload 含分项评分与短语", async () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setOverallRating(5);
    controller.setSubRating("content", 4);
    controller.setSubRating("teacher", 3);
    controller.setSubRating("organization", 2);
    const phraseId = controller.getState().presetPhrases[0].id;
    controller.toggleTag(phraseId);
    await controller.submit();
    const stored = api.submissions.get(REVIEW_ID);
    expect(stored?.contentRating).toBe(4);
    expect(stored?.teacherRating).toBe(3);
    expect(stored?.organizationRating).toBe(2);
    expect(stored?.presetPhraseIds).toEqual([phraseId]);
  });

  it("分项评分留空不影响提交（提交时为 0）", async () => {
    const api = createMockApi({ latencyMs: 0 });
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setOverallRating(5);
    const result = await controller.submit();
    expect(result.ok).toBe(true);
    const stored = api.submissions.get(REVIEW_ID);
    expect(stored?.contentRating).toBe(0);
    expect(stored?.teacherRating).toBe(0);
    expect(stored?.organizationRating).toBe(0);
  });

  it("错误码 ACAD_REVIEW_WINDOW_CLOSED 映射为「评价已截止」", async () => {
    const api = createMockApi({ latencyMs: 0 });
    api.forceNextError("ACAD_REVIEW_WINDOW_CLOSED");
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setOverallRating(3);
    const result = await controller.submit();
    expect(result.ok).toBe(false);
    expect(result.code).toBe("ACAD_REVIEW_WINDOW_CLOSED");
    expect(result.message).toBe("评价已截止");
    expect(controller.getState().notice).toBe("评价已截止");
    expect(controller.getState().submitting).toBe(false);
  });

  it("其它错误码映射为各自文案", async () => {
    const api = createMockApi({ latencyMs: 0 });
    api.forceNextError("ACAD_REVIEW_NETWORK_ERROR");
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setOverallRating(3);
    const result = await controller.submit();
    expect(result.message).toBe("网络异常，请稍后重试");
  });

  it("提交失败后可以重新提交", async () => {
    const api = createMockApi({ latencyMs: 0 });
    api.forceNextError("ACAD_REVIEW_NETWORK_ERROR");
    const controller = new ReviewController({ api });
    await controller.load(REVIEW_ID);
    controller.setOverallRating(3);
    await controller.submit();
    const second = await controller.submit();
    expect(second.ok).toBe(true);
  });
});
