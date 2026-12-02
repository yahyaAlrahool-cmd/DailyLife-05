import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { ProgressRecords } from "@/components/data/LearningRecords";
import { progressOptions } from "@/services/queries";
import { LoadingRecords, RecordsError, MissingRecords } from "@/components/data/QueryStates";

const SimpleProgressPage = lazy(() =>
  import("@/components/simple/ProgressPage").then((m) => ({ default: m.ProgressPage })),
);

type ProgressSearch = { classic?: string | undefined };

export const Route = createFileRoute("/_authenticated/progress")({
  validateSearch: (s: Record<string, unknown>): ProgressSearch => ({
    classic: typeof s["classic"] === "string" ? s["classic"] : undefined,
  }),
  loader: async ({ context, location }) => {
    if (new URLSearchParams(location.searchStr).get("classic") === "1") {
      await context.queryClient.ensureQueryData(progressOptions(context.user.id));
    }
  },
  pendingComponent: LoadingRecords,
  errorComponent: RecordsError,
  notFoundComponent: MissingRecords,
  head: () => ({
    meta: [
      { title: "Progress — Daily Hour" },
      { name: "description", content: "Progress in Daily Hour, your daily English practice." },
      { property: "og:title", content: "Progress — Daily Hour" },
      { property: "og:description", content: "Progress in Daily Hour." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: ProgressRoute,
});

function ProgressRoute() {
  const { classic } = Route.useSearch();
  if (classic === "1") return <ProgressRecords />;
  return (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <SimpleProgressPage />
    </Suspense>
  );
}
