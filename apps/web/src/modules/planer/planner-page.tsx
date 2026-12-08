import { resolveProgress } from "@ibso/shared/planer";
import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  ErrorState,
  LoadingState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../ui";
import { fetchProgress, messageFor, progressKey, type SavedPlan } from "./api";
import { Calculator } from "./calculator";
import { PlansPanel } from "./plans-panel";
import { ProgressPanel } from "./progress-panel";

export function PlannerPage() {
  const [tab, setTab] = useState("progress");
  const [opened, setOpened] = useState<{ plan: SavedPlan; sequence: number }>();
  const [notice, setNotice] = useState("");
  const query = useQuery({
    queryKey: progressKey,
    queryFn: ({ signal }) => fetchProgress(signal),
  });
  const liveProgress = useMemo(
    () => resolveProgress(query.data?.entries ?? []),
    [query.data],
  );

  return (
    <section className="mx-auto grid min-w-0 max-w-6xl gap-[var(--space-2)]">
      <h1 className="wrap-anywhere text-3xl font-black font-wider uppercase tracking-tight">
        Fabrikplaner
      </h1>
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
          {query.data ? (
            <Calculator
              key={opened?.sequence ?? 0}
              liveProgress={liveProgress}
              opened={opened?.plan}
              onSaved={(plan) => {
                setNotice(`„${plan.name}“ wurde gespeichert.`);
                setTab("plans");
              }}
            />
          ) : query.isPending ? (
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
            onOpen={(plan) => {
              setOpened((previous) => ({
                plan,
                sequence: (previous?.sequence ?? 0) + 1,
              }));
              setTab("calculator");
            }}
          />
        </TabsContent>
      </Tabs>
    </section>
  );
}
