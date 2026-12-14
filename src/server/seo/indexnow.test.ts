import { describe, expect, it, vi } from "vitest";
import {
  buildIndexNowPayload,
  INDEXNOW_ENDPOINT,
  isPushablePublicOrigin,
  isValidIndexNowKey,
  submitIndexNowUrls,
} from "./indexnow";

describe("indexnow helpers", () => {
  it("validates IndexNow key format", () => {
    expect(isValidIndexNowKey("a7698b8b931344b2b980e2ee85772c16")).toBe(true);
    expect(isValidIndexNowKey("abc-1234-XYZ")).toBe(true);
    expect(isValidIndexNowKey("")).toBe(false);
    expect(isValidIndexNowKey("short")).toBe(false);
    expect(isValidIndexNowKey("invalid_key_with_underscore")).toBe(false);
  });

  it("checks pushable public HTTPS origins", () => {
    expect(isPushablePublicOrigin("https://blog.lyuy.top")).toBe(true);
    expect(isPushablePublicOrigin("https://blog.lyuy.top/")).toBe(true);
    expect(isPushablePublicOrigin("http://blog.lyuy.top")).toBe(false);
    expect(isPushablePublicOrigin("http://localhost:5173")).toBe(false);
    expect(isPushablePublicOrigin("https://localhost:5173")).toBe(false);
    expect(isPushablePublicOrigin("https://127.0.0.1")).toBe(false);
    expect(isPushablePublicOrigin("https://dev.local")).toBe(false);
  });

  it("builds normalized payload with deduplicated same-host URLs", () => {
    const payload = buildIndexNowPayload({
      siteUrl: "https://blog.lyuy.top/",
      key: "a7698b8b931344b2b980e2ee85772c16",
      urls: [
        "/blog/first-post",
        "https://blog.lyuy.top/blog/first-post",
        "/",
        "https://other.example.com/external",
        "  ",
      ],
    });

    expect(payload).toEqual({
      host: "blog.lyuy.top",
      key: "a7698b8b931344b2b980e2ee85772c16",
      keyLocation: "https://blog.lyuy.top/a7698b8b931344b2b980e2ee85772c16.txt",
      urlList: ["https://blog.lyuy.top/blog/first-post", "https://blog.lyuy.top/"],
    });
  });

  it("skips network request when key is invalid or origin is local", async () => {
    const fetchMock = vi.fn<typeof fetch>();

    const emptyKey = await submitIndexNowUrls({
      siteUrl: "https://blog.lyuy.top",
      key: "",
      urls: ["/blog/test"],
      fetchImpl: fetchMock,
    });
    expect(emptyKey).toEqual({ submitted: false, count: 0, reason: "invalid_or_empty_key" });

    const localOrigin = await submitIndexNowUrls({
      siteUrl: "http://localhost:5173",
      key: "a7698b8b931344b2b980e2ee85772c16",
      urls: ["/blog/test"],
      fetchImpl: fetchMock,
    });
    expect(localOrigin).toEqual({ submitted: false, count: 0, reason: "non_public_origin" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("treats 200 and 202 responses as successful submissions", async () => {
    const fetch200 = vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status: 200 }));
    const res200 = await submitIndexNowUrls({
      siteUrl: "https://blog.lyuy.top",
      key: "a7698b8b931344b2b980e2ee85772c16",
      urls: ["/blog/a", "/blog"],
      fetchImpl: fetch200,
    });

    expect(res200).toEqual({ submitted: true, status: 200, count: 2 });
    expect(fetch200).toHaveBeenCalledWith(
      INDEXNOW_ENDPOINT,
      expect.objectContaining({
        method: "POST",
        headers: { "Content-Type": "application/json; charset=utf-8" },
      }),
    );

    const fetch202 = vi.fn<typeof fetch>().mockResolvedValue(new Response("", { status: 202 }));
    const res202 = await submitIndexNowUrls({
      siteUrl: "https://blog.lyuy.top",
      key: "a7698b8b931344b2b980e2ee85772c16",
      urls: ["/blog/b"],
      fetchImpl: fetch202,
    });
    expect(res202).toEqual({ submitted: true, status: 202, count: 1 });
  });

  it("handles HTTP errors and network failures gracefully without throwing", async () => {
    const warnSpy = vi.spyOn(console, "warn").mockImplementation(() => {});

    const fetch422 = vi.fn<typeof fetch>().mockResolvedValue(new Response("invalid key", { status: 422 }));
    const res422 = await submitIndexNowUrls({
      siteUrl: "https://blog.lyuy.top",
      key: "a7698b8b931344b2b980e2ee85772c16",
      urls: ["/blog/a"],
      fetchImpl: fetch422,
    });
    expect(res422).toEqual({
      submitted: false,
      status: 422,
      count: 1,
      reason: "http_422",
    });

    const fetchReject = vi.fn<typeof fetch>().mockRejectedValue(new Error("network timeout"));
    const resErr = await submitIndexNowUrls({
      siteUrl: "https://blog.lyuy.top",
      key: "a7698b8b931344b2b980e2ee85772c16",
      urls: ["/blog/a"],
      fetchImpl: fetchReject,
    });
    expect(resErr).toEqual({
      submitted: false,
      count: 1,
      reason: "network timeout",
    });

    expect(warnSpy).toHaveBeenCalledTimes(2);
    warnSpy.mockRestore();
  });
});
