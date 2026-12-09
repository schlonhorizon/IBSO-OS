import type { SessionProfile } from "@ibso/shared";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useParams, useSearchParams } from "react-router";
import { sessionQueryKey } from "../../core/auth/gate";
import { SaveUploadPanel } from "../../core/savegame/save-upload";
import {
  EmptyState,
  ErrorState,
  LoadingState,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "../../ui";
import { archiveKey, fetchArchive, uploadSave } from "./api";
import { ArchiveTab } from "./archive-tab";
import { BuildingsTab } from "./buildings-tab";
import { CollectTab } from "./collect-tab";
import { sortArchive } from "./derive";
import { OverviewTab } from "./overview-tab";
import { PlayersTab } from "./players-tab";
import { SaveStatus } from "./save-status";
import { StatsGate } from "./stats-gate";
import { TimelineTab } from "./timeline-tab";
import { WithSave } from "./with-save";

export const TABS = [
  { value: "ueberblick", label: "Überblick" },
  { value: "bauwerke", label: "Bauwerke" },
  { value: "sammeln", label: "Sammeln und Kampf" },
  { value: "spieler", label: "Spieler" },
  { value: "archiv", label: "Archiv" },
  { value: "zeitverlauf", label: "Zeitverlauf" },
] as const;
type TabValue = (typeof TABS)[number]["value"];

const isTab = (value: string | null): value is TabValue =>
  TABS.some((tab) => tab.value === value);

export function SavePage() {
  const { id } = useParams();
  const client = useQueryClient();
  const [params, setParams] = useSearchParams();
  const archive = useQuery({
    queryKey: archiveKey,
    queryFn: ({ signal }) => fetchArchive(signal),
  });
  const tabParam = params.get("tab");
  const tab: TabValue = isTab(tabParam) ? tabParam : "ueberblick";
  const saves = archive.data ? sortArchive(archive.data) : [];
  // Ohne Auswahl in der Adresse gilt der neueste Stand nach Speicherzeitpunkt.
  const selected = saves.find((save) => String(save.id) === id) ?? saves[0];
  const selectedId = selected ? String(selected.id) : undefined;
  const isAdmin =
    client.getQueryData<SessionProfile>(sessionQueryKey)?.isAdmin === true;

  return (
    <div className="grid min-w-0 gap-[var(--space-3)]">
      <h1 className="text-3xl font-black font-wider uppercase text-fg sm:text-5xl">
        Spielstand
      </h1>
      <SaveUploadPanel
        upload={async (summary) => {
          const result = await uploadSave(summary);
          if (result === "saved")
            void client.invalidateQueries({
              queryKey: archiveKey,
              exact: true,
            });
          return result;
        }}
      />
      {archive.isPending && <LoadingState label="Archiv wird geladen …" />}
      {archive.isError && (
        <ErrorState
          message={archive.error.message}
          onRetry={() => void archive.refetch()}
        />
      )}
      {archive.data && saves.length === 0 && (
        <EmptyState
          title="Noch kein Spielstand"
          description="Das Archiv ist leer. Ziehe oben eine .sav-Datei in das Feld oder wähle sie aus, dann erscheinen hier die Auswertungen."
        />
      )}
      {selected && selectedId && (
        <>
          <SaveStatus saves={saves} selected={selected} />
          <Tabs
            value={tab}
            onValueChange={(value) =>
              setParams(
                (current) => {
                  const next = new URLSearchParams(current);
                  next.set("tab", value);
                  return next;
                },
                { replace: true },
              )
            }
          >
            <TabsList aria-label="Auswertungen des Spielstands">
              {TABS.map(({ value, label }) => (
                <TabsTrigger key={value} value={value}>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
            <TabsContent value="ueberblick">
              <WithSave id={selectedId}>
                {(save) => <OverviewTab save={save} />}
              </WithSave>
            </TabsContent>
            <TabsContent value="bauwerke">
              <WithSave id={selectedId}>
                {(save) => (
                  <StatsGate save={save}>
                    {(stats) => <BuildingsTab stats={stats} />}
                  </StatsGate>
                )}
              </WithSave>
            </TabsContent>
            <TabsContent value="sammeln">
              <WithSave id={selectedId}>
                {(save) => (
                  <StatsGate save={save}>
                    {(stats) => <CollectTab stats={stats} />}
                  </StatsGate>
                )}
              </WithSave>
            </TabsContent>
            <TabsContent value="spieler">
              <WithSave id={selectedId}>
                {(save) => (
                  <StatsGate save={save}>
                    {(stats) => (
                      <PlayersTab
                        stats={stats}
                        assignments={save.assignments}
                        canAssign={isAdmin}
                      />
                    )}
                  </StatsGate>
                )}
              </WithSave>
            </TabsContent>
            <TabsContent value="archiv">
              <ArchiveTab saves={saves} selectedId={selectedId} />
            </TabsContent>
            <TabsContent value="zeitverlauf">
              <TimelineTab count={saves.length} />
            </TabsContent>
          </Tabs>
        </>
      )}
    </div>
  );
}
