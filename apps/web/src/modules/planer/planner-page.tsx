import { resolveProgress } from "@ibso/shared/planer";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router";
import { useCreateIntent } from "../../core/create-intent";
import {
  ErrorState,
  LoadingState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../ui";
import {
  fetchPlan,
  fetchProgress,
  fetchWerk,
  fetchWerkRecipe,
  messageFor,
  planKey,
  progressKey,
  type SavedPlan,
  werkContextKey,
  werkeKey,
  werkRecipeKey,
} from "./api";
import { Calculator } from "./calculator";
import { PlansPanel } from "./plans-panel";
import { ProgressPanel } from "./progress-panel";
import {
  parseId,
  type WerkContext,
  WerkContextBar,
  type WerkSaveResult,
} from "./werk-context";

export function PlannerPage() {
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const werkId = parseId(params.get("werk"));
  const planId = parseId(params.get("plan"));
  const [tab, setTab] = useState(werkId || planId ? "calculator" : "progress");
  const [manual, setManual] = useState<{ plan: SavedPlan; key: string }>();
  const openCount = useRef(0);
  const [notice, setNotice] = useState("");
  const [saved, setSaved] = useState<WerkSaveResult>();
  const [resetCount, setResetCount] = useState(0);
  // „+ Neu → Neuer Plan“: leerer Rechner ohne geöffneten Plan und ohne Werk.
  useCreateIntent((next) => {
    next.delete("plan");
    next.delete("werk");
    setManual(undefined);
    setSaved(undefined);
    setResetCount((count) => count + 1);
    setTab("calculator");
  });
  const query = useQuery({
    queryKey: progressKey,
    queryFn: ({ signal }) => fetchProgress(signal),
  });
  const werk = useQuery({
    queryKey: werkContextKey(werkId ?? 0),
    queryFn: ({ signal }) => fetchWerk(werkId ?? 0, signal),
    enabled: werkId !== undefined,
    retry: false,
  });
  const recipe = useQuery({
    queryKey: werkRecipeKey(werkId ?? 0),
    queryFn: ({ signal }) => fetchWerkRecipe(werkId ?? 0, signal),
    enabled: werkId !== undefined,
    retry: false,
  });
  // Die URL-Planung wird je Besuch einmal geladen: Ein Neuladen im Hintergrund
  // würde sonst die Eingaben im Rechner ersetzen.
  const urlPlan = useQuery({
    queryKey: planKey(planId ?? 0),
    queryFn: () => fetchPlan(planId ?? 0),
    enabled: planId !== undefined,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  const liveProgress = useMemo(
    () => resolveProgress(query.data?.entries ?? []),
    [query.data],
  );

  const opened =
    manual ??
    (urlPlan.data && {
      plan: urlPlan.data,
      key: `plan-${urlPlan.data.id}`,
    });
  const waitingForPlan = planId !== undefined && urlPlan.isPending;
  const context: WerkContext | undefined = werk.data && {
    id: werk.data.id,
    name: werk.data.name,
    planId: opened?.plan.id,
  };

  function openPlan(plan: SavedPlan) {
    openCount.current += 1;
    setManual({ plan, key: `open-${openCount.current}` });
    setTab("calculator");
  }

  function werkSaved(result: WerkSaveResult) {
    if (werkId === undefined) return;
    setSaved(result);
    // Derselbe Plan bleibt im Rechner stehen, ein neuer ersetzt ihn.
    setManual({
      plan: result.plan,
      key:
        opened && opened.plan.id === result.plan.id
          ? opened.key
          : `plan-${result.plan.id}`,
    });
    setParams(
      { werk: String(werkId), plan: String(result.plan.id) },
      {
        replace: true,
      },
    );
    void client.invalidateQueries({ queryKey: werkeKey });
  }

  return (
    <section className="mx-auto grid min-w-0 max-w-6xl gap-[var(--space-4)]">
      <h1 className="wrap-anywhere text-3xl font-black font-wider uppercase tracking-tight">
        Fabrikplaner
      </h1>
      {werkId !== undefined && (
        <WerkContextBar
          werk={werk.data}
          recipe={recipe.data}
          loading={werk.isPending}
          error={werk.isError ? messageFor(werk.error) : undefined}
          loadedPlanId={opened?.plan.id}
          saved={saved}
          onLoadPlan={(id) => {
            setManual(undefined);
            setParams({ werk: String(werkId), plan: String(id) });
            setTab("calculator");
          }}
        />
      )}
      {planId !== undefined && urlPlan.isError && (
        <p className="text-danger wrap-anywhere" role="alert">
          {messageFor(urlPlan.error)}
        </p>
      )}
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList aria-label="Fabrikplaner">
          <TabsTrigger value="progress">Fortschritt</TabsTrigger>
          <TabsTrigger value="calculator">Rechner</TabsTrigger>
          <TabsTrigger value="plans">Pläne</TabsTrigger>
        </TabsList>
        <TabsContent
          value="progress"
          forceMount
          className="data-[state=inactive]:hidden"
        >
          {query.data ? (
            <ProgressPanel progress={query.data} />
          ) : query.isPending ? (
            <LoadingState label="Fortschritt wird geladen …" />
          ) : (
            <ErrorState
              message={messageFor(query.error)}
              onRetry={() => void query.refetch()}
            />
          )}
        </TabsContent>
        <TabsContent
          value="calculator"
          forceMount
          className="data-[state=inactive]:hidden"
        >
          {query.data && !waitingForPlan ? (
            <Calculator
              key={`${resetCount}-${opened?.key ?? "empty"}`}
              liveProgress={liveProgress}
              opened={opened?.plan}
              werkContext={context}
              onWerkSaved={werkSaved}
              onSaved={(plan) => {
                setNotice(`„${plan.name}“ wurde gespeichert.`);
                setTab("plans");
              }}
            />
          ) : query.isPending || waitingForPlan ? (
            <LoadingState label="Fortschritt wird geladen …" />
          ) : (
            <ErrorState
              message={messageFor(query.error)}
              onRetry={() => void query.refetch()}
            />
          )}
        </TabsContent>
        <TabsContent value="plans">
          <PlansPanel
            notice={notice}
            onNotice={setNotice}
            inWerkContext={context !== undefined}
            onOpen={openPlan}
            onDeleted={(id) => {
              // Ein gelöschter Plan bleibt nicht im Rechner und nicht in der URL.
              if (opened?.plan.id !== id && planId !== id) return;
              setManual(undefined);
              setSaved(undefined);
              setParams(werkId === undefined ? {} : { werk: String(werkId) }, {
                replace: true,
              });
            }}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}
