import { Suspense, lazy } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { WordsManager } from "@/components/words/WordsManager";
import { LoadingRecords, MissingRecords, RecordsError } from "@/components/data/QueryStates";
import { phrasesOptions, wordsOptions } from "@/services/queries";

const WordsHubPage = lazy(() =>
  import("@/components/simple/WordsHubPage").then((m) => ({ default: m.WordsHubPage })),
);

type WordsSearch = {
  classic?: string | undefined;
  tab?: string | undefined;
};

export const Route = createFileRoute("/_authenticated/words/")({
  validateSearch: (s: Record<string, unknown>): WordsSearch => ({
    classic: typeof s["classic"] === "string" ? s["classic"] : undefined,
    tab: typeof s["tab"] === "string" ? s["tab"] : undefined,
  }),
  loader: async ({ context, location }) => {
    if (new URLSearchParams(location.searchStr).get("classic") === "1") {
      await Promise.all([
        context.queryClient.ensureQueryData(wordsOptions(context.user.id)),
        context.queryClient.ensureQueryData(phrasesOptions(context.user.id)),
      ]);
    }
  },
  pendingComponent: LoadingRecords,
  errorComponent: RecordsError,
  notFoundComponent: MissingRecords,
  head: () => ({
    meta: [
      { title: "Words — Daily Hour" },
      { name: "description", content: "Words in Daily Hour, your daily English practice." },
    ],
  }),
  component: WordsIndexRoute,
});

function WordsIndexRoute() {
  const { classic } = Route.useSearch();
  if (classic === "1") return <WordsManager />;
  return (
    <Suspense fallback={<div className="min-h-[40vh]" />}>
      <WordsHubPage />
    </Suspense>
  );
}
