import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, test } from "vite-plus/test";
import { NarratorIndicator, narratorStatus, type NarratorStatus } from "./narrator-indicator";

const LABELS = {
  blocked: "Tap me",
  error: "Broken",
  generating: "Writing",
  ready: "Ready",
  speaking: "Speaking",
};

describe("narratorStatus", () => {
  const idle = {
    enabled: true,
    muted: false,
    audioStatus: "ready",
    speaking: false,
    generating: false,
    error: null,
  } as const;

  test.each<[NarratorStatus, Partial<Parameters<typeof narratorStatus>[0]>]>([
    ["ready", {}],
    ["off", { enabled: false, audioStatus: "error", speaking: true }],
    ["off", { muted: true, audioStatus: "idle" }],
    ["off", { muted: true, generating: true }],
    ["error", { audioStatus: "unsupported", speaking: true }],
    ["error", { audioStatus: "error" }],
    ["blocked", { audioStatus: "idle", speaking: true }],
    ["speaking", { speaking: true, generating: true, error: "failed" }],
    ["generating", { generating: true, error: "failed" }],
    ["error", { error: "failed" }],
  ])("is %s for %o", (status, change) => {
    expect(narratorStatus({ ...idle, ...change })).toBe(status);
  });
});

describe("NarratorIndicator", () => {
  const markup = (status: NarratorStatus, detail: string | null = null) =>
    renderToStaticMarkup(
      <NarratorIndicator status={status} labels={LABELS} detail={detail} className="text-teal">
        <i />
      </NarratorIndicator>,
    );

  test("is nothing when off and a button when the browser blocks audio", () => {
    expect(markup("off")).toBe("");
    expect(markup("blocked")).toMatch(/^<button .*>Tap me<\/button>$/);
  });

  test("shows the game's graphic, with an error's detail in the tooltip", () => {
    expect(markup("speaking")).toMatch(/text-teal" title="Speaking" aria-label="Speaking"><i>/);
    expect(markup("error", "No key")).toContain('title="No key" aria-label="Broken"');
  });
});
