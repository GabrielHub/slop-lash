import { createHash } from "crypto";
import { readdirSync, readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";
import type { NextConfig } from "next";

const configDir = path.dirname(fileURLToPath(import.meta.url));

/** The `public/` directories whose URLs carry a content version (`src/lib/asset-url.ts`). */
const VERSIONED_DIRS = ["sfx", "models", "fonts", "tutorials"];

/** A short hash of every file in a `public/` directory, names included. */
function contentVersion(dir: string): string {
  const root = path.join(configDir, "public", dir);
  const hash = createHash("sha256");
  const files = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => path.join(entry.parentPath, entry.name))
    .sort();
  for (const file of files) hash.update(path.relative(root, file)).update(readFileSync(file));
  return hash.digest("hex").slice(0, 8);
}

const nextConfig: NextConfig = {
  // AGENTS.md is the canonical agent guide; keep next dev from appending its own blocks.
  agentRules: false,
  experimental: { agentUpgrade: false },
  turbopack: {
    root: configDir,
  },
  env: {
    NEXT_PUBLIC_ASSET_VERSION: JSON.stringify(
      Object.fromEntries(VERSIONED_DIRS.map((dir) => [dir, contentVersion(dir)])),
    ),
  },
  headers: async () =>
    // In development the version is fixed at startup, so an edited file would stay stale.
    process.env.NODE_ENV === "development"
      ? []
      : [
          {
            source: `/:dir(${VERSIONED_DIRS.join("|")})/:path*`,
            has: [{ type: "query", key: "v" }],
            headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
          },
        ],
};

export default nextConfig;
