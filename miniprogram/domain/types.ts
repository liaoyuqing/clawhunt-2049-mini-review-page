/** 页面与领域层的公共类型定义（不依赖 wx，可直接单测）。 */

/** 评价页的三种状态：可修改、只读、评价窗口已关闭。 */
export type ReviewState = "editable" | "readonly" | "closed";

/** 预设短语（选项来自接口，页面不写死文案）。 */
export interface PresetPhrase {
  id: string;
  text: string;
  /** 分组标签，便于页面分区展示。 */
  group: string;
}

/** 课程信息（课程名与期次）。 */
export interface CourseInfo {
  name: string;
  /** 期次，例如「2026 年第 3 期」。 */
  session: string;
  courseId: string;
}

/** 学员已提交的评价内容。 */
export interface ReviewSubmission {
  reviewId: string;
  submissionId: string;
  overallRating: number;
  contentRating: number;
  teacherRating: number;
  organizationRating: number;
  presetPhraseIds: string[];
  text: string;
  anonymous: boolean;
  submittedAt: number;
}

/** 提交评价的入参（与后端接口契约一致）。 */
export interface ReviewSubmitPayload {
  reviewId: string;
  overallRating: number;
  contentRating: number;
  teacherRating: number;
  organizationRating: number;
  presetPhraseIds: string[];
  text: string;
  anonymous: boolean;
  /** true 表示这是一次 24 小时内的修改。 */
  isModify: boolean;
}

/** 页面拉取到的评价上下文。 */
export interface ReviewContext {
  reviewId: string;
  course: CourseInfo;
  /** 评价窗口关闭时间戳（毫秒）；null 表示不设窗口结束时间。 */
  windowClosesAt: number | null;
  /** 学员提交过评价的时间戳（毫秒）；null 表示还没提交过。 */
  submittedAt: number | null;
  presetPhrases: PresetPhrase[];
  /** 已提交的评价内容（可修改 / 只读展示时回填）。 */
  existing: ReviewSubmission | null;
}
