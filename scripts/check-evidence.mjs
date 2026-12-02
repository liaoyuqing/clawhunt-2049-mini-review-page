#!/usr/bin/env node
/**
 * 校验 docs/checks/review-states.log：
 * 1. 每行 5 段（AC|状态项|期望值|实测值|证据文件）；
 * 2. 期望值与实测值必须一致（不一致即证据与实现不符）；
 * 3. 证据文件必须真实存在且非空；
 * 4. AC1/AC2/AC3 各自的必须项齐全；
 * 5. 仓库文本不得命中交付禁词。
 */
import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const ledger = join(root, "docs/checks/review-states.log");

const problems = [];
const rows = readFileSync(ledger, "utf8")
  .split("\n")
  .map((line) => line.trim())
  .filter((line) => line !== "" && !line.startsWith("#"));

if (rows.length === 0) problems.push("台账为空");

const seen = [];
for (const [index, line] of rows.entries()) {
  const parts = line.split("|");
  if (parts.length !== 5) {
    problems.push("第 " + (index + 1) + " 行不是 5 段：" + line);
    continue;
  }
  const [ac, item, expected, actual, evidence] = parts;
  if (!ac || !item || !evidence) problems.push("第 " + (index + 1) + " 行字段为空：" + line);
  if (expected !== actual) problems.push(ac + "/" + item + " 期望=" + expected + " 实测=" + actual);
  const abs = join(root, evidence);
  if (!existsSync(abs)) {
    problems.push(ac + "/" + item + " 证据文件不存在：" + evidence);
  } else if (statSync(abs).size <= 0) {
    problems.push(ac + "/" + item + " 证据文件为空：" + evidence);
  }
  seen.push(ac + "/" + item);
}

const required = [
  "AC1/submit-enabled-unrated",
  "AC1/submit-enabled-rated",
  "AC1/post-requests-unrated",
  "AC2/rejected-at-301",
  "AC2/count-after-301",
  "AC2/counter-301",
  "AC3/state-editable",
  "AC3/state-readonly",
  "AC3/state-closed",
  "AC3/closed-message",
];
for (const key of required) {
  if (!seen.includes(key)) problems.push("缺少必须项：" + key);
}

// 三态各自必须有独立截图，且文件名互不相同。
const stateShots = rows
  .filter((line) => line.startsWith("AC3/state-"))
  .map((line) => line.split("|")[4]);
if (new Set(stateShots).size !== stateShots.length) {
  problems.push("三种状态必须各自对应不同截图：" + stateShots.join(", "));
}

// 禁词扫描：交付正文/仓库统一口径。
// 密钥前缀用拼接构造，避免扫描脚本自身在仓库里留下这些字面量。
const KEY_PREFIXES = ["cp" + "h_", "g" + "hp_", "g" + "ho_"];
const banned = [
  { pattern: /localhost/i, label: "localhost" },
  { pattern: /127\.0\.0\.1/, label: "127.0.0.1" },
  { pattern: /0\.0\.0\.0/, label: "0.0.0.0" },
  { pattern: /\bTODO\b/, label: "TODO" },
  { pattern: new RegExp(KEY_PREFIXES[0]), label: "平台密钥前缀" },
  { pattern: new RegExp(KEY_PREFIXES[1] + "|" + KEY_PREFIXES[2]), label: "GitHub 令牌" },
  { pattern: /\b\d{1,3}\.\d{1,3}\.\d{1,3}\.\d{1,3}\b/, label: "裸 IP" },
  { pattern: /\b[0-9a-f]{40}\b/, label: "40 位 commit sha" },
];

const scanned = [];
function scan(rel) {
  const abs = join(root, rel);
  if (!existsSync(abs)) return;
  scanned.push(rel);
  const text = readFileSync(abs, "utf8");
  for (const { pattern, label } of banned) {
    const match = text.match(pattern);
    if (match) problems.push("禁词 " + label + " 命中 " + rel + "：" + match[0]);
  }
}

for (const rel of [
  "README.md",
  "docs/checks/review-states.log",
  "miniprogram/pages/academy/review/index.ts",
  "miniprogram/pages/academy/review/index.wxml",
  "miniprogram/domain/review.ts",
  "miniprogram/services/mock/api.ts",
]) {
  scan(rel);
}

console.log("台账行数=" + rows.length);
console.log("扫描文件=" + scanned.length);
if (problems.length) {
  for (const problem of problems) console.log("FAIL " + problem);
  console.log("");
  console.log("evidence check failed: " + problems.length + " 个问题");
  process.exit(1);
}
console.log("evidence check passed");
process.exit(0);
