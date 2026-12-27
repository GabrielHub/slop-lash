import { afterEach, beforeEach, describe, expect, test, vi } from "vite-plus/test";
import nextConfig from "../../next.config";

beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const versions = JSON.parse(nextConfig.env!.NEXT_PUBLIC_ASSET_VERSION!) as Record<string, string>;

describe("asset versions", () => {
  test("each hashed directory has its own version", () => {
    expect(Object.keys(versions).sort()).toEqual(["fonts", "models", "sfx", "tutorials"]);
    for (const version of Object.values(versions)) expect(version).toMatch(/^[0-9a-f]{8}$/);
    expect(new Set(Object.values(versions)).size).toBe(4);
  });

  test("a URL carries its directory's version, and only a hashed directory's", async () => {
    vi.stubEnv("NEXT_PUBLIC_ASSET_VERSION", JSON.stringify(versions));
    const { assetUrl } = await import("./asset-url");
    expect(assetUrl("/sfx/shared/submitted.mp3")).toBe(
      `/sfx/shared/submitted.mp3?v=${versions.sfx}`,
    );
    expect(assetUrl("/icons/meta.png")).toBe("/icons/meta.png");
  });

  test("without versions the URL is the plain path", async () => {
    vi.stubEnv("NEXT_PUBLIC_ASSET_VERSION", undefined);
    const { assetUrl } = await import("./asset-url");
    expect(assetUrl("/sfx/shared/submitted.mp3")).toBe("/sfx/shared/submitted.mp3");
  });

  test("only versioned requests are immutable, and none in development", async () => {
    const rules = await nextConfig.headers!();
    expect(rules).toHaveLength(1);
    expect(rules[0]).toMatchObject({
      has: [{ type: "query", key: "v" }],
      headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
    });
    vi.stubEnv("NODE_ENV", "development");
    expect(await nextConfig.headers!()).toEqual([]);
  });
});
