/** Health on the stored timeline at sim time t (a step function: hits land at once). */
export function healthAt(
  timeline: readonly (readonly number[])[],
  tMs: number,
  fallback: { A: number; B: number },
): { A: number; B: number } {
  let lo = 0;
  let hi = timeline.length - 1;
  if (hi < 0 || (timeline[0]![0] ?? 0) > tMs) return { A: fallback.A, B: fallback.B };
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if ((timeline[mid]![0] ?? 0) <= tMs) lo = mid;
    else hi = mid - 1;
  }
  const sample = timeline[lo]!;
  return { A: sample[1] ?? fallback.A, B: sample[2] ?? fallback.B };
}
