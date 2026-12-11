import { getRequest } from "@tanstack/react-start/server";

const ssrHtmlStore = new WeakMap<Request, Map<string, string>>();

export function isSsrDocumentRequest(request: Request): boolean {
  try {
    return !new URL(request.url).pathname.startsWith("/_serverFn");
  } catch {
    return false;
  }
}

export function setSsrHtml(key: string, html: string, request?: Request): void {
  try {
    const req = request ?? getRequest();
    let map = ssrHtmlStore.get(req);
    if (!map) {
      map = new Map<string, string>();
      ssrHtmlStore.set(req, map);
    }
    map.set(key, html);
  } catch {
    // Ignore outside request context
  }
}

export function readSsrHtmlFromRequest(key: string): string | null {
  try {
    const req = getRequest();
    return ssrHtmlStore.get(req)?.get(key) ?? null;
  } catch {
    return null;
  }
}
