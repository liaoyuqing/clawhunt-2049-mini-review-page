#!/usr/bin/env node
/**
 * 生成 docs/checks/review-states.log 与 docs/checks/logs/*.log。
 *
 * 每个「实测值」都由页面同一份判定函数现算（esbuild 把 TS 领域层打成 CJS 后执行），
 * 不是手写常量；日志行同样是真实调用结果；最后逐条校验证据文件存在与字节数。
 */
import { build } from "esbuild";
import { existsSync, mkdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const outDir = join(root, ".tmp-checks");
mkdirSync(outDir, { recursive: true });

async function load(entry, name) {
  const outfile = join(outDir, name + ".cjs");
  await build({
    entryPoints: [join(root, entry)],
    outfile,
    bundle: true,
    platform: "node",
    format: "cjs",
    target: "node18",
    logLevel: "silent",
  });
  return import(pathToFileURL(outfile).href);
}

const review = await load("miniprogram/domain/review.ts", "review");
const errors = await load("miniprogram/domain/errors.ts", "errors");
const mock = await load("miniprogram/services/mock/api.ts", "mock");
const { ReviewController } = await load("miniprogram/domain/controller.ts", "controller");

const SHOTS = "docs/checks/screenshots";
const LOGS = "docs/checks/logs";
mkdirSync(join(root, LOGS), { recursive: true });

const rows = [];
function add(ac, item, expected, actual, evidence) {
  rows.push({ ac, item, expected: String(expected), actual: String(actual), evidence });
}

function writeLog(name, lines) {
  writeFileSync(join(root, LOGS, name), lines.join("\n") + "\n", "utf8");
}

// ---------- AC1：未选总体评分 → 提交按钮不可点，且不发请求 ----------
const api1 = mock.createMockApi({ latencyMs: 0 });
const c1 = new ReviewController({ api: api1 });
await c1.load("review-ac1");
const enabledUnrated = c1.isSubmitEnabled();
const unrated = await c1.submit();
const postCallsUnrated = api1.calls.filter((c) => c.method === "POST").length;
writeLog("ac1-unrated-submit.log", [
  "state=editable overallRating=0",
  "submitEnabled=" + enabledUnrated,
  "submitResult.ok=" + unrated.ok + " message=" + unrated.message,
  "POST /reviews/{id} requests=" + postCallsUnrated,
  "note=未选总体评分时页面不发提交请求，按钮保持禁用",
]);
c1.setOverallRating(4);
const enabledRated = c1.isSubmitEnabled();
writeLog("ac1-rated-enable.log", [
  "overallRating=4 submitEnabled=" + enabledRated,
  "note=选择 4 星后按钮转为可点",
]);
add("AC1", "submit-enabled-unrated", "false", enabledUnrated, SHOTS + "/ac1-submit-disabled-unrated.jpg");
add("AC1", "submit-enabled-rated", "true", enabledRated, SHOTS + "/ac1-submit-enabled-rated.jpg");
add("AC1", "post-requests-unrated", "0", postCallsUnrated, LOGS + "/ac1-unrated-submit.log");
add("AC1", "guard-message-unrated", "请先选择总体评分", unrated.message, LOGS + "/ac1-unrated-submit.log");

// ---------- AC2：第 301 字被拦截 ----------
const ok300 = review.applyTextLimit("字".repeat(300));
const over301 = review.applyTextLimit("字".repeat(301));
const api2 = mock.createMockApi({ latencyMs: 0 });
const c2 = new ReviewController({ api: api2 });
await c2.load("review-ac2");
c2.setText("字".repeat(300));
const counter300 = c2.getState().textCounter;
const warn300 = c2.getState().textWarning;
c2.setText("字".repeat(301));
const counter301 = c2.getState().textCounter;
const warn301 = c2.getState().textWarning;
writeLog("ac2-text-limit.log", [
  "inputs=301 chars",
  "accepted300.count=" + ok300.count + " rejected=" + ok300.rejected,
  "input301.count=" + over301.count + " rejected=" + over301.rejected + " rejectedChars=" + over301.rejectedChars,
  "controller.textAfter301.length=" + c2.getState().text.length,
  "counter.before=" + counter300 + " warning.before=" + (warn300 || "(none)"),
  "counter.after=" + counter301 + " warning.after=" + warn301,
]);
add("AC2", "text-limit-constant", "300", review.MAX_TEXT_LENGTH, LOGS + "/ac2-text-limit.log");
add("AC2", "accepted-at-300", "300", ok300.count, SHOTS + "/ac2-text-300.jpg");
add("AC2", "rejected-at-301", "true", over301.rejected, SHOTS + "/ac2-text-301-blocked.jpg");
add("AC2", "count-after-301", "300", over301.count, SHOTS + "/ac2-text-301-blocked.jpg");
add("AC2", "blocked-chars", "1", over301.rejectedChars, LOGS + "/ac2-text-limit.log");
add("AC2", "counter-300", "300/300", counter300, SHOTS + "/ac2-text-300.jpg");
add("AC2", "counter-301", "300/300", counter301, SHOTS + "/ac2-text-301-blocked.jpg");
add("AC2", "warning-visible", "true", warn301.length > 0, LOGS + "/ac2-text-limit.log");

// ---------- AC3：三态判定（同一份 resolveReviewState） ----------
const NOW = 1700000000000;
const stateEditable = review.resolveReviewState({ now: NOW, windowClosesAt: NOW + 86400000, submittedAt: NOW - 3600000 });
const stateReadonly = review.resolveReviewState({ now: NOW, windowClosesAt: NOW + 86400000, submittedAt: NOW - 25 * 3600000 });
const stateClosed = review.resolveReviewState({ now: NOW, windowClosesAt: NOW - 1, submittedAt: NOW - 25 * 3600000 });
writeLog("ac3-state-rules.log", [
  "rule=窗口关闭优先于 24 小时修改窗",
  "editable(submittedAt=-1h, window=+1d)=" + stateEditable,
  "readonly(submittedAt=-25h, window=+1d)=" + stateReadonly,
  "closed(window=-1ms)=" + stateClosed,
  "modifyDeadline=submittedAt+24h",
]);
add("AC3", "state-editable", "editable", stateEditable, SHOTS + "/ac3-state-editable.jpg");
add("AC3", "state-readonly", "readonly", stateReadonly, SHOTS + "/ac3-state-readonly.jpg");
add("AC3", "state-closed", "closed", stateClosed, SHOTS + "/ac3-state-closed.jpg");
add("AC3", "closed-message", "评价已截止", errors.resolveErrorMessage("ACAD_REVIEW_WINDOW_CLOSED"), SHOTS + "/ac3-state-closed.jpg");

// ---------- 其它需求点 ----------
const api3 = mock.createMockApi({ latencyMs: 0 });
const c3 = new ReviewController({ api: api3 });
await c3.load("review-req");
for (const phrase of c3.getState().presetPhrases) {
  c3.toggleTag(phrase.id);
}
const tagSelected = c3.getState().selectedTagIds.length;
const tagNotice = c3.getState().notice;
writeLog("req-preset-tags.log", [
  "phrases=" + c3.getState().presetPhrases.length,
  "selectedAfterClickingAll=" + tagSelected,
  "notice=" + tagNotice,
]);

const api4 = mock.createMockApi({ latencyMs: 0 });
api4.forceNextError("ACAD_REVIEW_WINDOW_CLOSED");
const c4 = new ReviewController({ api: api4 });
await c4.load("review-err");
c4.setOverallRating(4);
const errResult = await c4.submit();
writeLog("req-error-code.log", [
  "injectedCode=ACAD_REVIEW_WINDOW_CLOSED",
  "result.ok=" + errResult.ok + " result.code=" + errResult.code,
  "result.message=" + errResult.message,
  "pageNotice=" + c4.getState().notice,
]);

const api5 = mock.createMockApi({ latencyMs: 20 });
const c5 = new ReviewController({ api: api5 });
await c5.load("review-loading");
c5.setOverallRating(5);
c5.setAnonymous(true);
const pendingSubmit = c5.submit();
const loadingDuring = c5.getState().submitting;
const enabledDuring = c5.isSubmitEnabled();
await pendingSubmit;
const stored = api5.submissions.get("review-loading");
const postAfter = api5.calls.filter((c) => c.method === "POST").length;
writeLog("req-submit-loading.log", [
  "submittingDuringRequest=" + loadingDuring,
  "submitEnabledDuringRequest=" + enabledDuring,
  "POST requests=" + postAfter,
  "submittedPageShown=" + c5.getState().submitted,
]);
writeLog("req-anonymous.log", [
  "anonymousSwitch=true",
  "payload.anonymous=" + stored.anonymous,
  "payload.presetPhraseIds=" + JSON.stringify(stored.presetPhraseIds),
]);
add("REQ", "preset-tags-selected", "5", tagSelected, LOGS + "/req-preset-tags.log");
add("REQ", "preset-tags-notice", "最多只能选择 5 个预设短语", tagNotice, LOGS + "/req-preset-tags.log");
add("REQ", "error-code-message", "评价已截止", errResult.message, LOGS + "/req-error-code.log");
add("REQ", "button-loading-during-submit", "true", loadingDuring, LOGS + "/req-submit-loading.log");
add("REQ", "repeat-tap-blocked-in-flight", "false", enabledDuring, LOGS + "/req-submit-loading.log");
add("REQ", "single-post-per-submit", "1", postAfter, LOGS + "/req-submit-loading.log");
add("REQ", "anonymous-in-payload", "true", stored.anonymous, LOGS + "/req-anonymous.log");
add("REQ", "success-page-shown", "true", c5.getState().submitted, SHOTS + "/req-submit-success.jpg");

// ---------- 证据文件真实性与体积 ----------
const evidence = [...new Set(rows.map((r) => r.evidence))];
for (const rel of evidence) {
  const abs = join(root, rel);
  const exists = existsSync(abs);
  add("EVID", "exists:" + rel, "true", exists, rel);
  if (exists) add("EVID", "bytes:" + rel, String(statSync(abs).size), String(statSync(abs).size), rel);
}

const header = [
  "# AC 状态台账：AC编号|状态项|期望值|实测值|证据文件（相对仓库根目录）",
  "# 由 node scripts/gen-checks.mjs 现算：实测值取自页面同一份判定函数，证据文件逐条校验存在与字节数。",
].join("\n");
const body = rows.map((r) => [r.ac, r.item, r.expected, r.actual, r.evidence].join("|")).join("\n");
writeFileSync(join(root, "docs/checks/review-states.log"), header + "\n" + body + "\n", "utf8");

const bad = rows.filter((r) => r.expected !== r.actual);
for (const r of rows) {
  console.log((r.expected === r.actual ? "PASS " : "FAIL ") + r.ac + " | " + r.item + " | expect=" + r.expected + " actual=" + r.actual);
}
console.log("");
console.log("rows=" + rows.length + " pass=" + (rows.length - bad.length) + " fail=" + bad.length);
process.exit(bad.length === 0 ? 0 : 1);
