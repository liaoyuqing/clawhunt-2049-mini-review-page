import { describe, expect, it } from "vitest";
import { parseDevParams } from "@/domain/dev-params";

describe("联调入口参数解析", () => {
  it("空输入返回默认值", () => {
    const params = parseDevParams("");
    expect(params.state).toBeNull();
    expect(params.rating).toBe(0);
    expect(params.textMode).toBe("none");
    expect(params.submit).toBe(false);
  });

  it("undefined 输入返回默认值", () => {
    expect(parseDevParams(undefined).state).toBeNull();
  });

  it("解析 state", () => {
    expect(parseDevParams("state:readonly").state).toBe("readonly");
    expect(parseDevParams("state:closed").state).toBe("closed");
    expect(parseDevParams("state:editable").state).toBe("editable");
  });

  it("非法 state 被忽略", () => {
    expect(parseDevParams("state:bogus").state).toBeNull();
  });

  it("解析评分与分项评分", () => {
    const params = parseDevParams("rating:4,rate:content:5,rate:teacher:3,rate:organization:2");
    expect(params.rating).toBe(4);
    expect(params.subRatings.content).toBe(5);
    expect(params.subRatings.teacher).toBe(3);
    expect(params.subRatings.organization).toBe(2);
  });

  it("解析短语数量与文字模式", () => {
    const params = parseDevParams("tags:3,text:maxtext");
    expect(params.tagCount).toBe(3);
    expect(params.textMode).toBe("maxtext");
  });

  it("非法文字模式回落到 none", () => {
    expect(parseDevParams("text:weird").textMode).toBe("none");
  });

  it("解析匿名与提交开关", () => {
    const params = parseDevParams("anonymous,submit,error:ACAD_REVIEW_WINDOW_CLOSED,delay:500");
    expect(params.anonymous).toBe(true);
    expect(params.submit).toBe(true);
    expect(params.errorCode).toBe("ACAD_REVIEW_WINDOW_CLOSED");
    expect(params.submitDelayMs).toBe(500);
  });

  it("anonymous:false 可关闭匿名", () => {
    expect(parseDevParams("anonymous:false").anonymous).toBe(false);
  });

  it("未知键被忽略而不报错", () => {
    expect(() => parseDevParams("whatever:1")).not.toThrow();
  });

  it("逗号分隔的多项可同时解析", () => {
    const params = parseDevParams("state:closed,rating:5,tags:2,text:full,anonymous");
    expect(params.state).toBe("closed");
    expect(params.rating).toBe(5);
    expect(params.tagCount).toBe(2);
    expect(params.textMode).toBe("full");
    expect(params.anonymous).toBe(true);
  });
});
