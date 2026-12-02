#!/usr/bin/env node
/**
 * 反向对照（故意把校验拆掉，确认对应用例变红）。
 *
 * 只做两处最小改动，跑完必定还原（try/finally + 备份）：
 *   1. 去掉 isSubmitEnabled 的总体评分判据 → AC1 相关用例必须失败；
 *   2. 把文字上限从「拦截」改成「不拦截」 → AC2 相关用例必须失败。
 *
 * 失败即证明用例真的在守这两条 AC；如果改坏后仍然全绿，说明用例是空转。
 */
import { execFileSync } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");
const target = join(root, "miniprogram/domain/review.ts");
const original = readFileSync(target, "utf8");

const MUTATIONS = [
  {
    name: "去掉总体评分必选判据",
    expectSpec: "tests/review.spec.ts",
    apply(source) {
      return source.replace(
        "  return input.overallRating > 0;",
        "  return true; // 反向对照：故意去掉必选判据"
      );
    },
  },
  {
    name: "文字上限改为不拦截",
    expectSpec: "tests/review.spec.ts",
    apply(source) {
      return source.replace(
        "  if (chars.length <= limit) {",
        "  if (true) { // 反向对照：故意让上限失效"
      );
    },
  },
];

function runSpec(spec) {
  try {
    const out = execFileSync("npx", ["vitest", "run", spec, "--reporter=dot"], {
      cwd: root,
      encoding: "utf8",
      shell: true,
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { code: 0, out };
  } catch (error) {
    return { code: error.status ?? 1, out: String(error.stdout || "") + String(error.stderr || "") };
  }
}

function summarize(out) {
  const tests = out.match(/Tests\s+(\d+) failed \| (\d+) passed/);
  if (tests) return "failed=" + tests[1] + " passed=" + tests[2];
  const allPassed = out.match(/Tests\s+(\d+) passed \((\d+)\)/);
  if (allPassed) return "failed=0 passed=" + allPassed[1];
  return "failed=?";
}

let bad = 0;
const lines = [];

try {
  for (const mutation of MUTATIONS) {
    const mutated = mutation.apply(original);
    if (mutated === original) {
      lines.push("SETUP_FAIL " + mutation.name + "：源码没有发生改动，反向对照无效");
      bad += 1;
      continue;
    }
    writeFileSync(target, mutated, "utf8");
    const result = runSpec(mutation.expectSpec);
    const ok = result.code !== 0;
    if (!ok) bad += 1;
    lines.push(
      (ok ? "RED_AS_EXPECTED " : "STILL_GREEN ") +
        mutation.name +
        " | spec=" + mutation.expectSpec +
        " | exit=" + result.code +
        " | " + summarize(result.out)
    );
  }
} finally {
  writeFileSync(target, original, "utf8");
  const restored = readFileSync(target, "utf8") === original;
  lines.push("RESTORE " + (restored ? "ok" : "FAILED"));
  if (!restored) bad += 1;
}

const after = runSpec("tests/review.spec.ts");
lines.push("BASELINE_AFTER_RESTORE exit=" + after.code + " | " + summarize(after.out));
if (after.code !== 0) bad += 1;

for (const line of lines) console.log(line);
console.log("");
console.log("reverse-control problems=" + bad);
process.exit(bad === 0 ? 0 : 1);
