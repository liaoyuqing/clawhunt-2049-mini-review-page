import { describe, expect, it } from "vitest";
import {
  MAX_PRESET_TAGS,
  MAX_TEXT_LENGTH,
  MODIFY_WINDOW_MS,
  applyTextLimit,
  countTextChars,
  isSubmitEnabled,
  resolveModifyDeadline,
  resolveReviewState,
  togglePresetTag,
  validateForSubmit,
} from "@/domain/review";

describe("AC1 · 总体评分必选：未选时提交按钮不可点", () => {
  it("未选总体评分时 isSubmitEnabled 返回 false", () => {
    expect(isSubmitEnabled({ overallRating: 0, submitting: false, state: "editable" })).toBe(false);
  });

  it("总体评分为负数同样不可提交", () => {
    expect(isSubmitEnabled({ overallRating: -1, submitting: false, state: "editable" })).toBe(false);
  });

  it("选了 1 星后可提交", () => {
    expect(isSubmitEnabled({ overallRating: 1, submitting: false, state: "editable" })).toBe(true);
  });

  it("选了 5 星后可提交", () => {
    expect(isSubmitEnabled({ overallRating: 5, submitting: false, state: "editable" })).toBe(true);
  });

  it("提交中不可提交（防止重复提交）", () => {
    expect(isSubmitEnabled({ overallRating: 5, submitting: true, state: "editable" })).toBe(false);
  });

  it("readonly 与 closed 状态一律不可提交", () => {
    expect(isSubmitEnabled({ overallRating: 5, submitting: false, state: "readonly" })).toBe(false);
    expect(isSubmitEnabled({ overallRating: 5, submitting: false, state: "closed" })).toBe(false);
  });

  it("validateForSubmit 在未选评分时给出提示", () => {
    expect(validateForSubmit({ overallRating: 0, text: "", selectedTagIds: [] })).toBe("请先选择总体评分");
  });
});

describe("AC2 · 文字评价上限 300 字", () => {
  it("常量上限为 300", () => {
    expect(MAX_TEXT_LENGTH).toBe(300);
  });

  it("300 字输入被完整接受", () => {
    const input = "字".repeat(300);
    const result = applyTextLimit(input);
    expect(result.rejected).toBe(false);
    expect(result.count).toBe(300);
    expect(result.value).toBe(input);
    expect(result.rejectedChars).toBe(0);
  });

  it("第 301 字被拦截，计数停在 300", () => {
    const result = applyTextLimit("字".repeat(301));
    expect(result.rejected).toBe(true);
    expect(result.count).toBe(300);
    expect(result.value.length).toBe(300);
    expect(result.rejectedChars).toBe(1);
  });

  it("超出多字时报告被拦截的字数", () => {
    const result = applyTextLimit("字".repeat(305));
    expect(result.rejected).toBe(true);
    expect(result.rejectedChars).toBe(5);
    expect(result.count).toBe(300);
  });

  it("空串合法", () => {
    const result = applyTextLimit("");
    expect(result.rejected).toBe(false);
    expect(result.count).toBe(0);
  });

  it("中英文混排按码点计数", () => {
    expect(countTextChars("中文abc")).toBe(5);
  });

  it("emoji 不被拆成两个字", () => {
    expect(countTextChars("👍")).toBe(1);
  });

  it("超出上限时 validateForSubmit 报错", () => {
    expect(validateForSubmit({ overallRating: 4, text: "字".repeat(301), selectedTagIds: [] })).toBe(
      "文字评价最多 300 字",
    );
  });
});

describe("AC3 · 三态判定", () => {
  const now = 1_700_000_000_000;

  it("未提交且窗口未关 → editable", () => {
    expect(resolveReviewState({ now, windowClosesAt: now + 1000, submittedAt: null })).toBe("editable");
  });

  it("提交后 24 小时内 → editable（可修改）", () => {
    expect(
      resolveReviewState({ now, windowClosesAt: now + 100000, submittedAt: now - 1000 }),
    ).toBe("editable");
  });

  it("提交后恰好 24 小时 → 仍可修改（边界包含）", () => {
    expect(
      resolveReviewState({ now, windowClosesAt: now + 100000, submittedAt: now - MODIFY_WINDOW_MS }),
    ).toBe("editable");
  });

  it("提交后超过 24 小时 → readonly", () => {
    expect(
      resolveReviewState({ now, windowClosesAt: now + 100000, submittedAt: now - MODIFY_WINDOW_MS - 1 }),
    ).toBe("readonly");
  });

  it("评价窗口已关闭 → closed（优先于 readonly）", () => {
    expect(
      resolveReviewState({ now, windowClosesAt: now - 1, submittedAt: now - MODIFY_WINDOW_MS - 1 }),
    ).toBe("closed");
  });

  it("窗口关闭时间在 null 时不关闭", () => {
    expect(resolveReviewState({ now, windowClosesAt: null, submittedAt: null })).toBe("editable");
  });

  it("修改截止时间 = 提交时间 + 24 小时", () => {
    expect(resolveModifyDeadline(now)).toBe(now + MODIFY_WINDOW_MS);
  });

  it("未提交过则没有修改截止时间", () => {
    expect(resolveModifyDeadline(null)).toBeNull();
  });
});

describe("预设短语最多 5 个", () => {
  it("上限常量为 5", () => {
    expect(MAX_PRESET_TAGS).toBe(5);
  });

  it("选到第 5 个允许", () => {
    let selected: string[] = [];
    for (let i = 0; i < 5; i += 1) {
      const result = togglePresetTag(selected, `t${i}`);
      expect(result.rejected).toBe(false);
      selected = result.selected;
    }
    expect(selected.length).toBe(5);
  });

  it("选第 6 个被拦截，选择保持不变", () => {
    const selected = ["a", "b", "c", "d", "e"];
    const result = togglePresetTag(selected, "f");
    expect(result.rejected).toBe(true);
    expect(result.selected.length).toBe(5);
    expect(result.selected).toEqual(selected);
    expect(result.reason).toBe("最多只能选择 5 个预设短语");
  });

  it("再次点击已选短语即取消", () => {
    const result = togglePresetTag(["a", "b"], "a");
    expect(result.rejected).toBe(false);
    expect(result.selected).toEqual(["b"]);
  });

  it("超限时 validateForSubmit 报错", () => {
    expect(
      validateForSubmit({ overallRating: 4, text: "", selectedTagIds: ["a", "b", "c", "d", "e", "f"] }),
    ).toBe("预设短语最多选择 5 个");
  });
});
