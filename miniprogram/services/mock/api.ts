/**
 * 内置 mock 服务：满足 GET /reviews/{id}、GET /review-phrases、POST /reviews/{id} 契约。
 * 全部数据为虚构演示数据，不含任何真实个人信息或客户名称。
 */

import type {
  PresetPhrase,
  ReviewContext,
  ReviewSubmitPayload,
} from "../../domain/types";
import type { ReviewApi } from "../types";

export interface MockCall {
  method: string;
  path: string;
  ok: boolean;
  code: string;
}

export interface MockApiOptions {
  now?: () => number;
  latencyMs?: number;
  /** 强制下一次提交返回的错误码，用于取证错误分支。 */
  forceErrorCode?: string | null;
}

export interface MockApi extends ReviewApi {
  /** 调用流水，便于证据核对走的是真实接口契约。 */
  calls: MockCall[];
  /** mock 内部保存的已提交评价。 */
  submissions: Map<string, ReviewSubmitPayload>;
  /** 每条评价的提交时间（决定「可修改 / 只读」）。 */
  submittedAtById: Map<string, number>;
  /** 预置一条已提交评价（取证造「只读 / 已截止」状态用）。 */
  seed: (reviewId: string, payload: ReviewSubmitPayload, submittedAt: number) => void;
  /** 让下一次提交返回指定错误码（取证用），传 null 取消。 */
  forceNextError: (code: string | null) => void;
  reset: () => void;
}

function delay(ms: number): Promise<void> {
  if (ms <= 0) {
    return Promise.resolve();
  }
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const DEMO_COURSE = {
  name: "产业加速营 · 供应链金融专题",
  session: "2026 年第 3 期",
  courseId: "course-supply-chain-2026-03",
};

export const DEMO_PHRASES: PresetPhrase[] = [
  { id: "p-content-organized", text: "课程内容体系完整", group: "内容" },
  { id: "p-content-case", text: "案例贴近真实业务", group: "内容" },
  { id: "p-content-practical", text: "实操演练可落地", group: "内容" },
  { id: "p-teacher-clear", text: "讲师讲解清晰", group: "讲师" },
  { id: "p-teacher-answer", text: "讲师答疑及时", group: "讲师" },
  { id: "p-teacher-experience", text: "讲师经验丰富", group: "讲师" },
  { id: "p-org-service", text: "组织安排有序", group: "组织" },
  { id: "p-org-venue", text: "场地体验良好", group: "组织" },
  { id: "p-org-material", text: "资料准备充分", group: "组织" },
];

/** 内置 mock 服务实现。 */
export function createMockApi(options: MockApiOptions = {}): MockApi {
  const now = options.now ?? (() => Date.now());
  const latencyMs = options.latencyMs ?? 300;
  const calls: MockCall[] = [];
  const submissions = new Map<string, ReviewSubmitPayload>();
  const submittedAtById = new Map<string, number>();
  let forceErrorCode: string | null = options.forceErrorCode ?? null;

  const record = (method: string, path: string, ok: boolean, code = "") => {
    calls.push({ method, path, ok, code });
  };

  const api: MockApi = {
    calls,
    submissions,
    submittedAtById,
    seed: (reviewId: string, payload: ReviewSubmitPayload, submittedAt: number) => {
      submissions.set(reviewId, { ...payload, presetPhraseIds: payload.presetPhraseIds.slice() });
      submittedAtById.set(reviewId, submittedAt);
    },
    forceNextError: (code: string | null) => {
      forceErrorCode = code;
    },
    reset: () => {
      calls.length = 0;
      submissions.clear();
      submittedAtById.clear();
      forceErrorCode = options.forceErrorCode ?? null;
    },
    async getPresetPhrases(): Promise<PresetPhrase[]> {
      record("GET", "/review-phrases", true);
      await delay(Math.round(latencyMs / 3));
      return DEMO_PHRASES.map((item) => ({ ...item }));
    },
    async getContext(reviewId: string): Promise<ReviewContext> {
      record("GET", `/reviews/${reviewId}`, true);
      await delay(latencyMs);
      const submitted = submissions.get(reviewId) ?? null;
      const submittedAt = submitted ? (submittedAtById.get(reviewId) ?? now()) : null;
      return {
        reviewId,
        course: { ...DEMO_COURSE },
        windowClosesAt: now() + 7 * 24 * 60 * 60 * 1000,
        submittedAt,
        presetPhrases: DEMO_PHRASES.map((item) => ({ ...item })),
        existing: submitted
          ? {
              reviewId,
              submissionId: "mock-sub-" + reviewId,
              overallRating: submitted.overallRating,
              contentRating: submitted.contentRating,
              teacherRating: submitted.teacherRating,
              organizationRating: submitted.organizationRating,
              presetPhraseIds: submitted.presetPhraseIds.slice(),
              text: submitted.text,
              anonymous: submitted.anonymous,
              submittedAt: submittedAt as number,
            }
          : null,
      };
    },
    async submit(payload: ReviewSubmitPayload): Promise<{ reviewId: string; submittedAt: number }> {
      const code = forceErrorCode;
      forceErrorCode = null;
      if (code) {
        record("POST", `/reviews/${payload.reviewId}`, false, code);
        await delay(latencyMs);
        const err = new Error(code) as Error & { code?: string; status?: number };
        err.code = code;
        err.status = 409;
        throw err;
      }
      record("POST", `/reviews/${payload.reviewId}`, true);
      await delay(latencyMs);
      submissions.set(payload.reviewId, { ...payload, presetPhraseIds: payload.presetPhraseIds.slice() });
      submittedAtById.set(payload.reviewId, now());
      return { reviewId: payload.reviewId, submittedAt: now() };
    },
  };
  return api;
}

const sharedMock = createMockApi();

export function getMockApi(): MockApi {
  return sharedMock;
}
