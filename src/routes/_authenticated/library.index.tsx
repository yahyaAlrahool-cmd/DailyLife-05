import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";

const LibraryPage = lazy(() =>
  import("@/components/simple/LibraryPage").then((m) => ({ default: m.LibraryPage })),
);

export const Route = createFileRoute("/_authenticated/library/")({
  head: () => ({
    meta: [{ title: "Library — Daily Hour" }],
  }),
  component: () => (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <LibraryPage />
    </Suspense>
  ),
});
