import { assetUrl } from "@/lib/asset-url";
import { createSoundBank } from "@/lib/sounds";

/** The studio audience, fetched only when the SlopLash tutorial plays. */
export const crowdBank = createSoundBank("sloplash-tutorial", {
  /** 3.5 s: cheers, then applause, from the first frame. */
  applause: { src: assetUrl("/tutorials/sloplash/crowd-applause.mp3") },
  /** 2.5 s: the laugh itself starts about 0.5 s in. */
  laugh: { src: assetUrl("/tutorials/sloplash/crowd-laugh.mp3") },
  /** 1.8 s: a gasp and an "ooh". */
  ooh: { src: assetUrl("/tutorials/sloplash/crowd-ooh.mp3") },
  /** 4.5 s: the big finale cheer. */
  cheer: { src: assetUrl("/tutorials/sloplash/crowd-cheer.mp3") },
});

/** Seconds of lead-in before the laugh file's laugh. */
export const LAUGH_LEAD = 0.45;
