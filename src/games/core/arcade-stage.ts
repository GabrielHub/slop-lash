import { useEffect } from "react";
import { preload } from "react-dom";
import { assetUrl } from "@/lib/asset-url";

export const arenaModel = assetUrl("/models/slopspin/arena.glb");
export const harborModel = assetUrl("/models/slophaul/harbor.glb");
export const mascotModel = assetUrl("/models/slopserve/mascots.glb");

/** Fetch only what this screen will need. Only the TV uses sound effects. */
export function useArcadeWarmup(
  model: string | null,
  load: () => Promise<unknown>,
  sounds?: { preload(): void },
) {
  useEffect(() => {
    if (!model) return;
    sounds?.preload();
    if (!window.WebGL2RenderingContext) return;
    // Match the GLTF loader's fetch credentials so its request can reuse the response.
    preload(model, { as: "fetch", crossOrigin: "anonymous", fetchPriority: "low" });
    // The game still owns fallback and retries if the chunk failed to load.
    void load().catch(() => {});
  }, [model, load, sounds]);
}
