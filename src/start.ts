import { createCsrfMiddleware, createMiddleware, createStart } from "@tanstack/react-start";
import { blockAnthropicCrawlerResponse } from "@/server/security/anthropicBlock";

const csrfMiddleware = createCsrfMiddleware({
  filter: (ctx) => ctx.handlerType === "serverFn",
});

const blockAnthropicMiddleware = createMiddleware().server(async ({ next, request }) => {
  const blocked = blockAnthropicCrawlerResponse(request);
  if (blocked) {
    return blocked;
  }
  return next();
});

export const startInstance = createStart(() => ({
  requestMiddleware: [blockAnthropicMiddleware, csrfMiddleware],
}));
