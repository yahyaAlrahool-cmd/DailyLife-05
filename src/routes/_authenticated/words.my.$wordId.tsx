import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";

const WordDetailPage = lazy(() =>
  import("@/components/simple/WordDetailPage").then((m) => ({ default: m.WordDetailPage })),
);

export const Route = createFileRoute("/_authenticated/words/my/$wordId")({
  head: () => ({
    meta: [{ title: "Word practice — Daily Hour" }],
  }),
  component: WordDetailRoute,
});

function WordDetailRoute() {
  const { wordId } = Route.useParams();
  return (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <WordDetailPage wordId={wordId} />
    </Suspense>
  );
}
