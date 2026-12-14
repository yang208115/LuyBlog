import { normalizeSiteUrl, toAbsoluteUrl } from "@/shared/seo";

export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

const INDEXNOW_KEY_RE = /^[a-zA-Z0-9-]{8,128}$/;
const LOCAL_HOSTNAMES = new Set(["localhost", "127.0.0.1", "0.0.0.0", "[::1]", "::1"]);

export type IndexNowPayload = {
  host: string;
  key: string;
  keyLocation: string;
  urlList: string[];
};

export type IndexNowSubmitResult = {
  submitted: boolean;
  status?: number;
  count: number;
  reason?: string;
};

/**
 * 校验 IndexNow key 是否符合官方字符规范（8–128 位字母、数字或连字符）。
 */
export function isValidIndexNowKey(key: string): boolean {
  return INDEXNOW_KEY_RE.test(key.trim());
}

/**
 * 判断站点基础 URL 是否为可公开推送的 HTTPS 生产域名，避免本地开发或内网地址误推送。
 */
export function isPushablePublicOrigin(siteUrl: string): boolean {
  try {
    const parsed = new URL(normalizeSiteUrl(siteUrl));
    if (parsed.protocol !== "https:") return false;
    const hostname = parsed.hostname.toLowerCase();
    if (!hostname || LOCAL_HOSTNAMES.has(hostname) || hostname.endsWith(".local")) {
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

/**
 * 构建 IndexNow 提交请求体：将路径转为同域绝对 URL、过滤跨域名链接、去重并限制单批最多 10000 条。
 */
export function buildIndexNowPayload(options: {
  siteUrl: string;
  key: string;
  urls: string[];
}): IndexNowPayload {
  const base = normalizeSiteUrl(options.siteUrl);
  const parsedBase = new URL(base);
  const host = parsedBase.host;
  const trimmedKey = options.key.trim();

  const seen = new Set<string>();
  const urlList: string[] = [];

  for (const raw of options.urls) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    try {
      const abs = toAbsoluteUrl(trimmed, base);
      const parsed = new URL(abs);
      if (parsed.host !== host) continue;
      if (seen.has(abs)) continue;
      seen.add(abs);
      urlList.push(abs);
      if (urlList.length >= 10_000) break;
    } catch {
      // 忽略无法解析的非法 URL
    }
  }

  return {
    host,
    key: trimmedKey,
    keyLocation: `${base}/${trimmedKey}.txt`,
    urlList,
  };
}

/**
 * 向 IndexNow 端点提交变更 URL 列表；校验不通过或请求失败时安全降级，绝不抛出异常。
 */
export async function submitIndexNowUrls(options: {
  siteUrl: string;
  key: string;
  urls: string[];
  fetchImpl?: typeof fetch;
}): Promise<IndexNowSubmitResult> {
  const key = options.key.trim();
  if (!isValidIndexNowKey(key)) {
    return { submitted: false, count: 0, reason: "invalid_or_empty_key" };
  }

  if (!isPushablePublicOrigin(options.siteUrl)) {
    return { submitted: false, count: 0, reason: "non_public_origin" };
  }

  const payload = buildIndexNowPayload({
    siteUrl: options.siteUrl,
    key,
    urls: options.urls,
  });

  if (payload.urlList.length === 0) {
    return { submitted: false, count: 0, reason: "empty_url_list" };
  }

  const fetchFn = options.fetchImpl ?? fetch;

  try {
    const response = await fetchFn(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
      },
      body: JSON.stringify(payload),
      signal: AbortSignal.timeout(5000),
    });

    if (response.status === 200 || response.status === 202) {
      return {
        submitted: true,
        status: response.status,
        count: payload.urlList.length,
      };
    }

    const bodyText = await response.text().catch(() => "");
    console.warn(
      JSON.stringify({
        event: "indexnow_push_failed",
        status: response.status,
        count: payload.urlList.length,
        body: bodyText.slice(0, 300),
      }),
    );

    return {
      submitted: false,
      status: response.status,
      count: payload.urlList.length,
      reason: `http_${response.status}`,
    };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    console.warn(
      JSON.stringify({
        event: "indexnow_push_failed",
        count: payload.urlList.length,
        error: message,
      }),
    );

    return {
      submitted: false,
      count: payload.urlList.length,
      reason: message,
    };
  }
}
