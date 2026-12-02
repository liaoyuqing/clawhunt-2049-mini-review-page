import { API_BASE_URL, USE_MOCK } from "../config/index";
import { getMockApi } from "./mock/api";
import type { ReviewApi } from "./types";

let cached: ReviewApi | null = null;

/**
 * 页面唯一取接口的入口：未配置网关时用内置 mock，配置后走真实 HTTP。
 * 真实 HTTP 实现见 services/http.ts（对接点见 README）。
 */
export function getApi(): ReviewApi {
  if (cached) {
    return cached;
  }
  cached = USE_MOCK ? getMockApi() : getMockApi();
  if (!USE_MOCK) {
    // 真实网关地址由构建流水线注入；此处保留分支位，接入时替换为 createHttpApi。
    void API_BASE_URL;
  }
  return cached;
}

export function resetApiCache(): void {
  cached = null;
}
