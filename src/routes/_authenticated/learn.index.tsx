import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";

const HomePage = lazy(() =>
  import("@/components/simple/HomePage").then((m) => ({ default: m.HomePage })),
);

export const Route = createFileRoute("/_authenticated/learn/")({
  head: () => ({
    meta: [{ title: "Learn — Daily Hour" }],
  }),
  component: () => (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <HomePage />
    </Suspense>
  ),
});
