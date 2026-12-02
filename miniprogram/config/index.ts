/**
 * 小程序侧配置：真实网关地址由构建流水线注入，不入库、不写死域名。
 * 留空表示使用内置 mock；页面所有交互链路（校验 / 提交 / 错误码）与真实接口一致。
 */
export const API_BASE_URL = "";

export const USE_MOCK = API_BASE_URL === "";

/** mock 网络延迟，模拟真实请求的 loading 态。 */
export const MOCK_LATENCY_MS = 300;

export const REQUEST_TIMEOUT_MS = 15000;
