import { createIsomorphicFn } from "@tanstack/react-start";
import { readSsrHtmlFromRequest } from "@/server/ssrHtmlStore";

export const getSsrHtml = createIsomorphicFn()
  .server((key: string): string | null => readSsrHtmlFromRequest(key))
  .client((_key: string): string | null => null);
