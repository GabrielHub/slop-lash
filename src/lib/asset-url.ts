/** Each hashed public directory's content version (`next.config.ts`); empty in tests and scripts. */
const VERSIONS: Record<string, string | undefined> = JSON.parse(
  process.env.NEXT_PUBLIC_ASSET_VERSION ?? "{}",
);

/**
 * A `public/` file's URL with its directory's version, which makes it cacheable
 * for good: any change to the directory changes the URL.
 */
export function assetUrl(path: `/${string}`): string {
  const version = VERSIONS[path.split("/")[1]!];
  return version ? `${path}?v=${version}` : path;
}
