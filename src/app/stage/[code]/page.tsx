import type { Metadata } from "next";
import { RoomScreen } from "@/room/shell";

export const metadata: Metadata = {
  title: "Stage",
};

/** Renders each code once and caches it: the room itself loads in the browser. */
export function generateStaticParams() {
  return [];
}

export default async function StagePage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  return <RoomScreen code={code} layout="stage" />;
}
