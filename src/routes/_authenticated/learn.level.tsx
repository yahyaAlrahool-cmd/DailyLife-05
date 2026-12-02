import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";

const LevelPage = lazy(() =>
  import("@/components/simple/LevelPage").then((m) => ({ default: m.LevelPage })),
);

export const Route = createFileRoute("/_authenticated/learn/level")({
  head: () => ({
    meta: [{ title: "My level — Daily Hour" }],
  }),
  component: () => (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <LevelPage />
    </Suspense>
  ),
});
