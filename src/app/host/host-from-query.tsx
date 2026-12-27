"use client";

import { Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { TopBar } from "@/components/top-bar";
import { HostForm } from "./host-form";
import { parseHostGameParam } from "./host-game-param";

function HostFormFromQuery() {
  return <HostForm initialGameType={parseHostGameParam(useSearchParams().get("game"))} />;
}

/**
 * Reads the game in the browser, so the page itself is static. Until then only
 * the bar shows, never the form for the wrong game. The boundary lives in here
 * rather than in the page, so a warp still waits for the form's code.
 */
export function HostFromQuery() {
  return (
    <Suspense
      fallback={
        <div className="min-h-svh flex flex-col" data-warp-root>
          <TopBar backHref="/" backLabel="Back to home" />
        </div>
      }
    >
      <HostFormFromQuery />
    </Suspense>
  );
}
