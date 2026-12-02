import type {
  PresetPhrase,
  ReviewContext,
  ReviewSubmitPayload,
} from "../domain/types";

export interface ReviewApi {
  /** 拉取评价上下文：课程信息、窗口时间、已提交内容、预设短语。 */
  getContext: (reviewId: string) => Promise<ReviewContext>;
  /** 拉取预设短语选项（需求：预设短语选项从接口获取）。 */
  getPresetPhrases: () => Promise<PresetPhrase[]>;
  /** 提交评价；修改时带 isModify=true。 */
  submit: (payload: ReviewSubmitPayload) => Promise<{ reviewId: string; submittedAt: number }>;
}

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}
