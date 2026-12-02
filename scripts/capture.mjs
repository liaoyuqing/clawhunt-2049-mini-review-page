#!/usr/bin/env node
/**
 * 用本机微信开发者工具 CLI 逐状态截图取证。
 *
 * 每个状态都走页面自己的联调入口（`dev=` 查询参数），参数只调用页面方法，
 * 不绕过任何校验与渲染路径。截图前先 refresh 并插入等待，避免拍到白屏。
 *
 * 用法：
 *   node scripts/capture.mjs                 # 跑全部状态
 *   node scripts/capture.mjs ac3-state-closed  # 只跑指定状态
 *
 * 环境变量：WECHATIDE_CLIENT（默认 dsh-4）、WECHATIDE_CLI、USERPROFILE。
 */
import { execFileSync } from "node:child_process";
import { mkdirSync, existsSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const project = resolve(here, "..");
const shotsDir = join(project, "docs/checks/screenshots");
mkdirSync(shotsDir, { recursive: true });

const CLI = process.env.WECHATIDE_CLI || "E:\\微信web开发者工具\\wechatide.cmd";
const CLIENT = process.env.WECHATIDE_CLIENT || "dsh-4";
const env = { ...process.env, USERPROFILE: process.env.USERPROFILE || "C:\\Users\\Administrator" };

const PAGE = "pages/academy/review/index";

/** 截图清单：name → 页面参数与滚动位置。 */
const SHOTS = [
  { name: "ac1-submit-disabled-unrated", query: "", scrollTop: 1180, note: "未选总体评分，提交按钮置灰不可点" },
  { name: "ac1-submit-enabled-rated", query: "dev=rating:4", scrollTop: 1180, note: "选了 4 星，提交按钮变为可点主色" },
  { name: "ac2-text-300", query: "dev=rating:4,text:full", scrollTop: 1420, note: "正好 300 字，计数 300/300，无拦截提示" },
  { name: "ac2-text-301-blocked", query: "dev=rating:4,text:maxtext", scrollTop: 1420, note: "输入 301 字，拦截 1 字，计数停在 300/300" },
  { name: "ac3-state-editable", query: "dev=state:editable,rating:4,rate:content:5,tags:2,text:full", scrollTop: 0, note: "可修改态：已选评分与短语，底部为保存修改" },
  { name: "ac3-state-readonly", query: "dev=state:readonly,seed:submitted", scrollTop: 0, note: "只读态：顶部提示超过 24 小时，评分与文字只读展示" },
  { name: "ac3-state-closed", query: "dev=state:closed,seed:submitted", scrollTop: 0, note: "已截止态：显示「评价已截止」，无表单" },
  { name: "req-submit-success", query: "dev=rating:5,rate:content:4,tags:2,text:full,anonymous,submit,delay:900", scrollTop: 0, note: "提交成功页" },
];

function run(tool, args) {
  const cmd = [CLI, "-c", CLIENT, tool, ...args].map((part) => (/\s/.test(part) ? JSON.stringify(part) : part));
  const raw = execFileSync("cmd.exe", ["/d", "/c", cmd.join(" ")], { encoding: "utf8", env, maxBuffer: 16 * 1024 * 1024 });
  const start = raw.indexOf("{");
  if (start < 0) return { ok: false, raw };
  try {
    return JSON.parse(raw.slice(start));
  } catch {
    return { ok: false, raw };
  }
}

function sleep(ms) {
  execFileSync(process.execPath, ["-e", "setTimeout(()=>{}, " + ms + ")"], { stdio: "ignore" });
}

const wanted = process.argv.slice(2);
const list = wanted.length ? SHOTS.filter((s) => wanted.includes(s.name)) : SHOTS;
let failed = 0;

for (const shot of list) {
  const file = join(shotsDir, shot.name + ".jpg");
  const open = run("simulator_open_page", ["--project", project, "--page", PAGE, "--query", shot.query]);
  if (!open.ok) {
    console.log("OPEN_FAIL " + shot.name + " " + JSON.stringify(open).slice(0, 200));
    failed += 1;
    continue;
  }
  sleep(3500);
  if (shot.scrollTop > 0) {
    run("automation_viewport_action", ["--project", project, "--action", "pageScrollTo", "--scroll-top", String(shot.scrollTop)]);
    sleep(1200);
  }
  const res = run("simulator_screenshot", ["--project", project, "--path", file, "--wait", "2"]);
  const ok = res && res.ok && existsSync(file);
  console.log(
    (ok ? "SHOT_OK   " : "SHOT_FAIL ") +
      shot.name +
      " bytes=" + (ok ? statSync(file).size : 0) +
      " query=" + (shot.query || "(none)") +
      " scroll=" + shot.scrollTop
  );
  if (!ok) {
    failed += 1;
    console.log("  detail " + JSON.stringify(res).slice(0, 400));
  }
  sleep(600);
}

console.log("");
console.log("shots=" + list.length + " ok=" + (list.length - failed) + " fail=" + failed);
process.exit(failed === 0 ? 0 : 1);
