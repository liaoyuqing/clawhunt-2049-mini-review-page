import { describe, expect, it } from "vitest";
import {
  DEFAULT_ERROR_MESSAGE,
  REVIEW_ERROR_MESSAGES,
  WINDOW_CLOSED_CODE,
  resolveErrorMessage,
} from "@/domain/errors";

describe("接口错误码 → 页面文案", () => {
  it("ACAD_REVIEW_WINDOW_CLOSED 显示「评价已截止」", () => {
    expect(resolveErrorMessage("ACAD_REVIEW_WINDOW_CLOSED")).toBe("评价已截止");
  });

  it("窗口关闭错误码常量一致", () => {
    expect(WINDOW_CLOSED_CODE).toBe("ACAD_REVIEW_WINDOW_CLOSED");
  });

  it("修改时限过期显示只读文案", () => {
    expect(resolveErrorMessage("ACAD_REVIEW_MODIFY_EXPIRED")).toContain("只读");
  });

  it("文字超长错误码显示 300 字提示", () => {
    expect(resolveErrorMessage("ACAD_REVIEW_TEXT_TOO_LONG")).toBe("文字评价最多 300 字");
  });

  it("短语超限错误码显示 5 个提示", () => {
    expect(resolveErrorMessage("ACAD_REVIEW_TAG_LIMIT")).toBe("预设短语最多选择 5 个");
  });

  it("未知错误码回落到通用文案", () => {
    expect(resolveErrorMessage("SOMETHING_UNKNOWN")).toBe(DEFAULT_ERROR_MESSAGE);
  });

  it("空错误码回落到通用文案", () => {
    expect(resolveErrorMessage("")).toBe(DEFAULT_ERROR_MESSAGE);
    expect(resolveErrorMessage(null)).toBe(DEFAULT_ERROR_MESSAGE);
    expect(resolveErrorMessage(undefined)).toBe(DEFAULT_ERROR_MESSAGE);
  });

  it("错误码表覆盖了需求点名的窗口关闭码", () => {
    expect(Object.keys(REVIEW_ERROR_MESSAGES)).toContain("ACAD_REVIEW_WINDOW_CLOSED");
  });

  it("通用文案不暴露原始错误码", () => {
    expect(DEFAULT_ERROR_MESSAGE).not.toContain("_");
  });
});
