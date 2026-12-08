import {
  ArrowRight,
  Bell,
  Copy,
  Layers,
  Monitor,
  Plus,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Trash2,
} from "lucide-react";
import { useCallback, useState } from "react";
import {
  Avatar,
  Badge,
  Button,
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
  clampParticleCount,
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  ErrorState,
  Field,
  Input,
  LoadingState,
  MeterBar,
  NavMenuTrigger,
  Panel,
  PanelHeader,
  PanelTitle,
  ParticleCanvas,
  type ParticleScene,
  PinPad,
  type PinPadStatus,
  SegmentedControl,
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectLabel,
  SelectSeparator,
  SelectTrigger,
  SelectValue,
  STATUS_BADGE_LABEL,
  StatGrid,
  StatItem,
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
  Textarea,
  Tile,
  TileCode,
  TileMeta,
  TileTitle,
  Toggle,
  useToast,
} from "../ui";
import { MainframeStatus } from "./mainframe-status";
import { useTheme } from "./theme";

const CORE_SWATCHES = [
  { name: "Orange", token: "--orange", className: "bg-orange text-on-orange" },
  { name: "Neon", token: "--neon", className: "bg-neon text-on-orange" },
  { name: "Blau", token: "--blue", className: "bg-blue text-on-blue" },
  { name: "Schwarz", token: "--black", className: "bg-black text-white" },
  { name: "Weiß", token: "--white", className: "bg-white text-black" },
  {
    name: "Anthrazit",
    token: "--anthracite",
    className: "bg-anthracite text-white",
  },
] as const;

const SURFACE_SWATCHES = [
  { name: "Hintergrund", token: "--bg", className: "bg-bg text-fg" },
  { name: "Fläche", token: "--surface", className: "bg-surface text-fg" },
  {
    name: "Fläche 2",
    token: "--surface-2",
    className: "bg-surface-2 text-fg",
  },
  { name: "Kachel", token: "--tile-bg", className: "bg-tile text-tile-ink" },
  {
    name: "Akzenttext",
    token: "--accent-text",
    className: "bg-surface text-accent",
  },
  { name: "Gefahr", token: "--danger", className: "bg-danger text-on-danger" },
  {
    name: "Erfolg",
    token: "--success",
    className: "bg-success text-on-success",
  },
] as const;

const SAMPLE_TILES = [
  {
    code: "IBSO-100",
    title: "Fundamentraster und Ausrichtung an Weltkoordinaten",
    series: "100er · Rohbau",
    count: "14 Normen",
    accent: "orange" as const,
  },
  {
    code: "IBSO-900",
    title: "Sondervorschriften für saisonale Baustellenobjekte",
    series: "900er · Sonderbau",
    count: "3 Normen",
    accent: "blue" as const,
  },
  {
    code: "IBSO-000",
    title: "Allgemeine Grundsätze und archivierte Bestandsakten",
    series: "000er · Archiv",
    count: "6 Normen",
    accent: "neutral" as const,
  },
] as const;

function SectionHeading({
  index,
  title,
  subtitle,
}: {
  index: string;
  title: string;
  subtitle: string;
}) {
  return (
    <div className="mb-6">
      <p className="mb-1.5 font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
        {index} · BAUSTEINE
      </p>
      <div className="flex flex-wrap items-end justify-between gap-4 border-b-[length:var(--border)] border-line pb-3">
        <h2 className="min-w-0 wrap-anywhere text-2xl font-black font-wider uppercase leading-tight text-fg sm:text-3xl">
          {title}
        </h2>
        <p className="min-w-0 text-sm text-fg-dim">{subtitle}</p>
      </div>
    </div>
  );
}

export function UiShowcase() {
  const { theme, toggleTheme } = useTheme();
  const { toast } = useToast();

  const [segmentValue, setSegmentValue] = useState<
    "alle" | "gueltig" | "entwurf"
  >("gueltig");
  const [seriesValue, setSeriesValue] = useState("100");
  const [tafelDemoOn, setTafelDemoOn] = useState(true);
  const [compactDemoOn, setCompactDemoOn] = useState(false);
  const [pinValue, setPinValue] = useState("42");
  const [pinStatus, setPinStatus] = useState<PinPadStatus>("idle");
  const [headingOpen, setHeadingOpen] = useState(true);
  const [barOpen, setBarOpen] = useState(true);
  const [particleRunId, setParticleRunId] = useState(1);
  const [particleRunning, setParticleRunning] = useState(false);

  const createShowcaseParticleScene = useCallback((): ParticleScene => {
    interface Spark {
      x: number;
      y: number;
      vx: number;
      vy: number;
      size: number;
      angle: number;
      spin: number;
      colorIndex: number;
    }
    let sparks: Spark[] = [];

    return {
      init(env) {
        const count = clampParticleCount(48, env.maxParticles);
        sparks = Array.from({ length: count }, (_, index) => ({
          x: ((index + 0.5) / count) * env.width,
          y: -12 - (index % 7) * 24,
          vx: ((index % 5) - 2) * 14,
          vy: 56 + (index % 6) * 18,
          size: 6 + (index % 4) * 2,
          angle: index * 0.6,
          spin: (index % 2 === 0 ? 1 : -1) * (2.2 + (index % 4) * 0.7),
          colorIndex: index % 5,
        }));
      },
      step(dt, _elapsedMs, env) {
        for (const spark of sparks) {
          spark.x += spark.vx * dt;
          spark.y += spark.vy * dt;
          spark.angle += spark.spin * dt;
          if (spark.y > env.height + 16) {
            spark.y = -12;
          }
        }
      },
      draw(ctx, env) {
        const colors = [
          env.palette.orange,
          env.palette.neon,
          env.palette.blue,
          env.palette.white,
          env.palette.success,
        ];
        for (const spark of sparks) {
          ctx.save();
          ctx.translate(spark.x, spark.y);
          ctx.rotate(spark.angle);
          ctx.fillStyle = colors[spark.colorIndex] ?? env.palette.orange;
          ctx.fillRect(
            -spark.size / 2,
            -spark.size / 2,
            spark.size,
            spark.size * 1.4,
          );
          ctx.restore();
        }
      },
      drawReduced(ctx, env) {
        const colors = [
          env.palette.orange,
          env.palette.neon,
          env.palette.blue,
          env.palette.white,
          env.palette.success,
        ];
        const count = Math.min(20, sparks.length);
        for (let i = 0; i < count; i++) {
          const x = ((i + 0.5) / count) * env.width;
          const y = env.height * (0.25 + ((i * 37) % 50) / 100);
          ctx.save();
          ctx.translate(x, y);
          ctx.rotate((i % 6) * 0.45);
          ctx.fillStyle = colors[i % colors.length] ?? env.palette.orange;
          ctx.fillRect(-5, -7, 10, 14);
          ctx.restore();
        }
      },
    };
  }, []);

  async function handleCopySampleCode() {
    const sampleCode = "IBSO-104";
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(sampleCode);
        toast({
          title: "Kennung kopiert",
          description: `${sampleCode} wurde in die Zwischenablage kopiert.`,
          variant: "success",
        });
        return;
      }
    } catch {
      // Fallback below when clipboard access is blocked
    }
    toast({
      title: "Zwischenablage nicht verfügbar",
      description: `Kennung ${sampleCode} konnte in dieser Umgebung nicht kopiert werden.`,
      variant: "danger",
    });
  }

  return (
    <div className="space-y-14">
      <header className="space-y-4">
        <p className="font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
          IBSO-OS · DESIGN-SYSTEM · /UI
        </p>
        <div className="flex flex-wrap items-end justify-between gap-6">
          <div className="min-w-0">
            <h1 className="wrap-anywhere text-3xl font-black font-wider uppercase leading-[0.95] tracking-[-0.02em] text-fg sm:text-6xl">
              Bausteine &amp; Tokens
            </h1>
            <p className="mt-3 max-w-2xl text-base text-fg-dim">
              Verbindliche Oberflächenelemente für alle IBSO-Module. Farben,
              Schriften, Ränder, Schatten und Leuchteffekte stammen
              ausschließlich aus den Tokens in{" "}
              <code className="font-mono text-sm text-accent">tokens.css</code>.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <Badge variant="accent" fixedWidth>
              Modus: {theme === "dark" ? "Dunkel" : "Hell"}
            </Badge>
            <Button variant="default" onClick={toggleTheme}>
              <SlidersHorizontal className="h-4 w-4" strokeWidth={2.25} />
              Modus umschalten
            </Button>
          </div>
        </div>
      </header>

      {/* 01 · Farben & Tokens */}
      <section aria-label="Farben und Tokens">
        <SectionHeading
          index="01"
          title="Farben & Tokens"
          subtitle="Grundwerte und semantische Flächen mit Kontrast ≥ 4,5:1"
        />
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {CORE_SWATCHES.map((swatch) => (
              <div
                key={swatch.token}
                className="min-w-0 border-[length:var(--border)] border-line bg-surface"
              >
                <div
                  className={`flex h-16 items-end p-2.5 wrap-anywhere font-mono text-xs font-bold ${swatch.className}`}
                >
                  {swatch.token}
                </div>
                <div className="px-2.5 py-2 wrap-anywhere text-xs font-extrabold font-wide uppercase text-fg">
                  {swatch.name}
                </div>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
            {SURFACE_SWATCHES.map((swatch) => (
              <div
                key={swatch.token}
                className="min-w-0 border-[length:var(--border)] border-line bg-surface"
              >
                <div
                  className={`flex h-14 items-end border-b border-line-soft p-2 font-mono text-[11px] font-bold ${swatch.className}`}
                >
                  Aa 4.5:1
                </div>
                <div className="p-2">
                  <div className="wrap-anywhere text-xs font-extrabold font-wide uppercase text-fg">
                    {swatch.name}
                  </div>
                  <div className="wrap-anywhere font-mono text-[11px] text-fg-faint">
                    {swatch.token}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* 02 · Typografie */}
      <section aria-label="Typografie">
        <SectionHeading
          index="02"
          title="Typografie"
          subtitle="Archivo variabel lokal · IBM Plex Mono für Kennzahlen und IDs"
        />
        <Panel>
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            <div className="min-w-0 space-y-3">
              <p className="wrap-anywhere font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
                ÜBERSCHRIFTEN · ARCHIVO 800–900 · 112–125 %
              </p>
              <p className="wrap-anywhere text-2xl font-black font-wider uppercase leading-none text-fg sm:text-4xl">
                IBSO-104 Normtafel
              </p>
              <p className="wrap-anywhere text-xl font-black font-wide uppercase leading-tight text-fg sm:text-2xl">
                Sektor West · Haupttrasse
              </p>
              <p className="text-base text-fg-dim">
                Fließtext in Archivo normaler Breite (16 px, Zeilenhöhe 1,5).
                Kein Leuchten auf Fließtext, sachlicher Behördenton und klare
                Lesbarkeit in beiden Modi.
              </p>
            </div>
            <div className="min-w-0 space-y-3 border-t border-line-soft pt-4 md:border-t-0 md:border-l md:pt-0 md:pl-6">
              <p className="wrap-anywhere font-mono text-xs font-bold uppercase tracking-[0.1em] text-accent">
                KENNZEICHEN · IBM PLEX MONO
              </p>
              <p className="wrap-anywhere font-mono text-xl font-bold text-accent sm:text-2xl">
                IBSO-204-A · REV 03
              </p>
              <p className="wrap-anywhere font-mono text-sm font-medium text-fg">
                KOORDINATEN: -142 880 / +64 120 · HÖHE +48 M
              </p>
              <p className="wrap-anywhere font-mono text-xs uppercase tracking-[0.08em] text-fg-faint">
                AKTENVERMERK · PRÜFUNG DURCH HAUPTQUARTIER MASSAGE-2(A-B)B
              </p>
            </div>
          </div>
        </Panel>
      </section>

      {/* 03 · Buttons & Badges */}
      <section aria-label="Buttons und Status-Badges">
        <SectionHeading
          index="03"
          title="Buttons & Badges"
          subtitle="Harte Schatten, dosiertes Leuchten bei Hover, keine Sprünge"
        />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Panel>
            <PanelHeader>
              <PanelTitle>Buttons</PanelTitle>
            </PanelHeader>
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary">
                  <Plus className="h-4 w-4" strokeWidth={2.5} />
                  Primäraktion
                </Button>
                <Button variant="default">Standard</Button>
                <Button variant="ghost">Ghost</Button>
                <Button variant="danger">
                  <Trash2 className="h-4 w-4" strokeWidth={2.5} />
                  Zurückziehen
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="default" size="sm">
                  Klein
                </Button>
                <Button variant="default" size="md">
                  Mittel
                </Button>
                <Button variant="default" size="lg">
                  Groß
                  <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Kennung IBSO-104 kopieren"
                  title="Kennung IBSO-104 kopieren"
                  onClick={() => void handleCopySampleCode()}
                >
                  <Copy className="h-4 w-4" strokeWidth={2.5} />
                </Button>
              </div>
              <div className="flex flex-wrap items-center gap-3">
                <Button variant="primary" disabled>
                  Primär gesperrt
                </Button>
                <Button variant="default" disabled>
                  Standard gesperrt
                </Button>
              </div>
            </div>
          </Panel>

          <Panel>
            <PanelHeader>
              <PanelTitle>Badges (Status)</PanelTitle>
            </PanelHeader>
            <div className="space-y-5">
              <div className="flex flex-wrap items-center gap-3">
                <Badge variant="draft">{STATUS_BADGE_LABEL.draft}</Badge>
                <Badge variant="valid">{STATUS_BADGE_LABEL.valid}</Badge>
                <Badge variant="withdrawn">
                  {STATUS_BADGE_LABEL.withdrawn}
                </Badge>
                <Badge variant="neutral">Archiv</Badge>
                <Badge variant="accent">Priorität</Badge>
              </div>
              <p className="text-sm text-fg-dim">
                Status-Badges kennzeichnen den Stand einer Norm im Verzeichnis
                und in der Detailansicht. Alle Varianten erfüllen 4,5:1 Kontrast
                in Hell und Dunkel.
              </p>
            </div>
          </Panel>
        </div>
      </section>

      {/* 04 · Kacheln, Karten & Panels */}
      <section aria-label="Kacheln, Karten und Panels">
        <SectionHeading
          index="04"
          title="Kacheln, Karten & Panels"
          subtitle="Kacheln bleiben im Dunkelmodus dunkel · Hover-Lift ohne Layoutsprung"
        />
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
            {SAMPLE_TILES.map((tile) => (
              <Tile key={tile.code} accent={tile.accent}>
                <TileCode>{tile.code}</TileCode>
                <TileTitle>{tile.title}</TileTitle>
                <TileMeta>
                  <span>{tile.series}</span>
                  <strong className="font-mono text-tile-ink">
                    {tile.count}
                  </strong>
                </TileMeta>
              </Tile>
            ))}
            <Tile variant="empty" asChild>
              <button
                type="button"
                onClick={() =>
                  toast({
                    title: "Neue Serie vormerken",
                    description: "Die Serienanlage folgt in Modul Normen (#5).",
                  })
                }
              >
                <Plus className="h-4 w-4" strokeWidth={2.5} />
                Neue Serie anlegen
              </button>
            </Tile>
          </div>

          <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
            <Card interactive>
              <CardHeader>
                <div className="min-w-0">
                  <CardTitle>Interaktive Karte</CardTitle>
                  <CardDescription>
                    Harter Schatten und kontrolliertes Anheben beim Überfahren.
                  </CardDescription>
                </div>
                <Badge variant="valid">Gültig</Badge>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-fg-dim">
                  Karten tragen strukturierte Modulinhalte, Kennzahlen oder
                  Übersichten ohne unnötige Dekoration.
                </p>
              </CardContent>
              <CardFooter>
                <span className="font-mono text-xs font-bold uppercase text-accent">
                  SEKTION A · 12 ELEMENTE
                </span>
              </CardFooter>
            </Card>

            <Panel accent="orange">
              <PanelHeader>
                <PanelTitle>Panel mit oranger Kante</PanelTitle>
                <Badge variant="neutral">Bauvorschrift</Badge>
              </PanelHeader>
              <p className="text-sm text-fg-dim">
                Panels fassen Formulare, Filterleisten oder Detailansichten
                zusammen. Die optionale 6-px-Kante links markiert wichtige
                Arbeitsbereiche.
              </p>
            </Panel>

            <Panel accent="blue">
              <PanelHeader>
                <PanelTitle>Panel mit blauer Kante</PanelTitle>
                <Badge variant="valid">Hinweis</Badge>
              </PanelHeader>
              <p className="text-sm text-fg-dim">
                Die blaue Akzentkante hebt Hinweise, Querverweise und ergänzende
                Systeminformationen visuell ab.
              </p>
            </Panel>
          </div>
        </div>
      </section>

      {/* 05 · Formulare & Auswahl */}
      <section aria-label="Formulare und Auswahl">
        <SectionHeading
          index="05"
          title="Formulare & Auswahl"
          subtitle="Kein Glow im Ruhezustand · Blauer Fokusrahmen bei Eingabe"
        />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Panel className="space-y-4">
            <PanelHeader>
              <PanelTitle>Eingabefelder</PanelTitle>
            </PanelHeader>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field
                label="Norm-Kennung"
                htmlFor="demo-code"
                hint="Automatisch fortlaufend je Serie."
                required
              >
                <Input
                  id="demo-code"
                  mono
                  required
                  defaultValue="IBSO-104"
                  placeholder="IBSO-000"
                />
              </Field>

              <Field
                label="Serie"
                htmlFor="demo-series"
                hint="Auswahl über Radix Select."
              >
                <Select value={seriesValue} onValueChange={setSeriesValue}>
                  <SelectTrigger id="demo-series" aria-label="Serie auswählen">
                    <SelectValue placeholder="Serie wählen …" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectGroup>
                      <SelectLabel>Hauptgruppen</SelectLabel>
                      <SelectItem value="100">
                        100er · Rohbau &amp; Raster
                      </SelectItem>
                      <SelectItem value="200">
                        200er · Logistik &amp; Bänder
                      </SelectItem>
                      <SelectItem value="300">
                        300er · Energieversorgung
                      </SelectItem>
                    </SelectGroup>
                    <SelectSeparator />
                    <SelectGroup>
                      <SelectLabel>Sonderbereiche</SelectLabel>
                      <SelectItem value="900">900er · Sonderbau</SelectItem>
                    </SelectGroup>
                  </SelectContent>
                </Select>
              </Field>
            </div>

            <Field
              label="Titel mit Validierungsfehler"
              htmlFor="demo-error"
              error="Mindestens 4 Zeichen erforderlich."
            >
              <Input id="demo-error" aria-invalid="true" defaultValue="HQ" />
            </Field>

            <Field label="Kurzbeschreibung (kompakt)" htmlFor="demo-desc-short">
              <Textarea
                id="demo-desc-short"
                size="short"
                placeholder="Knappe Zusammenfassung der Bauvorschrift …"
              />
            </Field>

            <Field
              label="Ausführliche Begründung (Standard)"
              htmlFor="demo-desc"
              hint="Standardhöhe für mehrzeilige Normtexte und Ausnahmen."
            >
              <Textarea
                id="demo-desc"
                placeholder="Technische Vorgaben, Abstände und Ausnahmen dokumentieren …"
              />
            </Field>
          </Panel>

          <Panel className="space-y-6">
            <PanelHeader>
              <PanelTitle>Umschalter &amp; Segmente</PanelTitle>
            </PanelHeader>

            <Field label="Status-Filter (Segmented Control)">
              <SegmentedControl
                ariaLabel="Status filtern"
                value={segmentValue}
                onValueChange={setSegmentValue}
                options={[
                  { value: "alle", label: "Alle" },
                  { value: "gueltig", label: "Gültig" },
                  { value: "entwurf", label: "Entwurf" },
                ]}
              />
            </Field>

            <div className="space-y-2">
              <p className="text-[11px] font-extrabold font-wide uppercase tracking-[0.1em] text-fg-dim">
                Reiter (Tabs)
              </p>
              <Tabs defaultValue="uebersicht">
                <TabsList aria-label="Beispiel-Reiter">
                  <TabsTrigger value="uebersicht">Übersicht</TabsTrigger>
                  <TabsTrigger value="details">Details</TabsTrigger>
                  <TabsTrigger value="protokoll">Protokoll</TabsTrigger>
                </TabsList>
                <TabsContent value="uebersicht">
                  <p className="text-sm text-fg-dim">
                    Reiter-Ansicht mit Tastatursteuerung (Pfeiltasten, Tab,
                    Fokus) im IBSO-Raster.
                  </p>
                </TabsContent>
                <TabsContent value="details">
                  <p className="text-sm text-fg-dim">
                    Zweiter Reiter für weiterführende Aktenangaben.
                  </p>
                </TabsContent>
                <TabsContent value="protokoll">
                  <p className="text-sm text-fg-dim">
                    Dritter Reiter für Buchungs- und Systemprotokolle.
                  </p>
                </TabsContent>
              </Tabs>
            </div>

            <div className="space-y-3">
              <p className="text-[11px] font-extrabold font-wide uppercase tracking-[0.1em] text-fg-dim">
                Toggle mit fester Zustandsbreite (kein Springen)
              </p>
              <div className="flex flex-wrap items-center gap-3">
                <Toggle
                  label="Tafeln"
                  icon={<Monitor className="h-4 w-4" strokeWidth={2.25} />}
                  pressed={tafelDemoOn}
                  onPressedChange={setTafelDemoOn}
                />
                <Toggle
                  label="Kompakt"
                  icon={<Layers className="h-4 w-4" strokeWidth={2.25} />}
                  pressed={compactDemoOn}
                  onPressedChange={setCompactDemoOn}
                />
                <Toggle label="Gesperrt" pressed={false} disabled />
              </div>
            </div>

            <div
              data-theme="dark"
              className="min-w-0 border-[length:var(--border)] border-line bg-black p-4 text-white"
            >
              <p className="mb-3 font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-fg-dim">
                Vorschau im dunklen Kopf-Kontext
              </p>
              <Toggle
                label="Tafel-Anzeige"
                icon={<Monitor className="h-4 w-4" strokeWidth={2.25} />}
                pressed={tafelDemoOn}
                onPressedChange={setTafelDemoOn}
                className="border-anthracite bg-transparent text-white"
              />
            </div>
          </Panel>
        </div>
      </section>

      {/* 06 · Avatare, Dialog & Toast */}
      <section aria-label="Avatare, Dialog und Toast">
        <SectionHeading
          index="06"
          title="Avatare, Dialog & Toast"
          subtitle="Eckige Rahmen, klares Fokusmanagement ohne Milchglas"
        />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <Panel className="space-y-5">
            <PanelHeader>
              <PanelTitle>Avatare</PanelTitle>
            </PanelHeader>
            <div className="flex flex-wrap items-end gap-4">
              <Avatar src="/team/schlon.jpg" alt="Schlon" size="xs" />
              <Avatar src="/team/tom.jpg" alt="Tom" size="sm" />
              <Avatar src="/team/grill.jpg" alt="Grill" size="md" />
              <Avatar src="/team/flxwdns.jpg" alt="FlxwDNS" size="lg" />
              <Avatar
                src="/team/rudolf.jpg"
                alt="Rudolf der Schneemann"
                size="xl"
                highlight
              />
            </div>
            <div className="flex flex-wrap items-center gap-3 border-t border-line-soft pt-4">
              <Avatar alt="Ficsit Pioneer" size="sm" />
              <Avatar alt="IBSO Leitung" size="md" highlight />
              <span className="font-mono text-xs text-fg-faint">
                Fallback-Initialen bei fehlendem Foto
              </span>
            </div>
          </Panel>

          <Panel className="space-y-5">
            <PanelHeader>
              <PanelTitle>Dialog &amp; Meldungen</PanelTitle>
            </PanelHeader>
            <div className="flex flex-wrap items-center gap-3">
              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="primary">Dialog öffnen</Button>
                </DialogTrigger>
                <DialogContent>
                  <DialogHeader>
                    <DialogTitle>Norm bestätigen</DialogTitle>
                    <DialogDescription>
                      Die Freigabe protokolliert dein Profil als
                      verantwortlichen Urheber im Ereignislog.
                    </DialogDescription>
                  </DialogHeader>
                  <p className="text-sm text-fg-dim">
                    Diese Vorschau zeigt den Radix-Dialog im IBSO-Stil mit
                    scharfer Kante, Neonrahmen und dunkler Überlagerung ohne
                    Weichzeichner.
                  </p>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="ghost">Abbrechen</Button>
                    </DialogClose>
                    <DialogClose asChild>
                      <Button
                        variant="primary"
                        onClick={() =>
                          toast({
                            title: "Vorgang bestätigt",
                            description: "Aktenvermerk wurde lokal vermerkt.",
                            variant: "success",
                          })
                        }
                      >
                        Freigeben
                      </Button>
                    </DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>

              <Dialog>
                <DialogTrigger asChild>
                  <Button variant="default">Breiter Dialog</Button>
                </DialogTrigger>
                <DialogContent size="lg">
                  <DialogHeader>
                    <DialogTitle>Serien-Details bearbeiten</DialogTitle>
                    <DialogDescription>
                      Breite Variante (680 px) für Formulare mit mehreren
                      Spalten.
                    </DialogDescription>
                  </DialogHeader>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <Field label="Präfix" htmlFor="dlg-prefix">
                      <Input id="dlg-prefix" mono defaultValue="IBSO-400" />
                    </Field>
                    <Field label="Bezeichnung" htmlFor="dlg-name">
                      <Input id="dlg-name" defaultValue="Schienenverkehr" />
                    </Field>
                  </div>
                  <DialogFooter>
                    <DialogClose asChild>
                      <Button variant="default">Schließen</Button>
                    </DialogClose>
                  </DialogFooter>
                </DialogContent>
              </Dialog>
            </div>

            <div className="flex flex-wrap items-center gap-3 border-t border-line-soft pt-4">
              <Button
                variant="default"
                onClick={() =>
                  toast({
                    title: "Hinweis aus dem Hauptquartier",
                    description: "Normtafel wurde synchronisiert.",
                  })
                }
              >
                <Bell className="h-4 w-4" strokeWidth={2.25} />
                Toast Hinweis
              </Button>
              <Button
                variant="ghost"
                onClick={() =>
                  toast({
                    title: "Norm gespeichert",
                    description: "IBSO-104 steht im Verzeichnis bereit.",
                    variant: "success",
                  })
                }
              >
                Toast Erfolg
              </Button>
              <Button
                variant="danger"
                onClick={() =>
                  toast({
                    title: "Zugriff abgelehnt",
                    description: "Fehlende Berechtigung für diese Serie.",
                    variant: "danger",
                  })
                }
              >
                <ShieldAlert className="h-4 w-4" strokeWidth={2.25} />
                Toast Fehler
              </Button>
            </div>
          </Panel>
        </div>
      </section>

      {/* 07 · PIN-Pad */}
      <section aria-label="PIN-Pad">
        <SectionHeading
          index="07"
          title="PIN-Pad"
          subtitle="Mechanische Tasten und Siebensegment-Anzeige"
        />
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-[minmax(0,var(--pinpad-width))_minmax(0,1fr)]">
          <PinPad
            value={pinValue}
            onChange={(next) => {
              setPinValue(next);
              if (pinStatus !== "idle" && pinStatus !== "locked") {
                setPinStatus("idle");
              }
            }}
            onComplete={(completed) =>
              toast({
                title: "PIN vollständig eingegeben",
                description: `${completed.length} Stellen erfasst (Demo ohne Prüfung).`,
              })
            }
            status={pinStatus}
          />
          <Panel className="min-w-0 space-y-4">
            <PanelHeader>
              <PanelTitle>Zustands-Vorschau</PanelTitle>
            </PanelHeader>
            <Field label="PIN-Pad-Zustand simulieren">
              <SegmentedControl
                ariaLabel="PIN-Pad-Zustand"
                value={pinStatus}
                onValueChange={setPinStatus}
                options={[
                  { value: "idle", label: "Bereit" },
                  { value: "success", label: "Erfolg" },
                  { value: "error", label: "Fehler" },
                  { value: "locked", label: "Gesperrt" },
                ]}
              />
            </Field>
            <p className="text-sm text-fg-dim">
              Das PIN-Pad unterstützt Maus-, Touch- und Tastatureingaben
              (Ziffern, Rücktaste, Escape). Leere Stellen zeigen eine schwache
              Geister-8, eine getippte Ziffer leuchtet kurz auf und wird dann
              zum Mittelstrich. Bei Freigabe läuft eine Neonlinie um das
              Gehäuse. Ein Fehler lässt die Anzeige wackeln und rot aufflackern.
            </p>
            <p className="font-mono text-xs uppercase text-fg-faint">
              Aktuelle Eingabelänge: {pinValue.length} / 4 Stellen
            </p>
          </Panel>
        </div>
      </section>

      {/* 08 · Lade-, Fehler- & Leerzustände */}
      <section aria-label="Lade-, Fehler- und Leerzustände">
        <SectionHeading
          index="08"
          title="Lade-, Fehler- & Leerzustände"
          subtitle="Einheitliche Rückmeldungen in Shell und Modulen"
        />
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <LoadingState
            label="Normverzeichnis wird abgerufen …"
            detail="Verbindung zum lokalen IBSO-Speicher besteht."
          />
          <ErrorState
            title="Abruf fehlgeschlagen"
            message="Die angeforderten Daten konnten nicht vom Server geladen werden."
            onRetry={() =>
              toast({
                title: "Abruf wiederholt",
                description: "Testaktion aus der Fehlerkarte ausgelöst.",
              })
            }
          />
          <EmptyState
            title="Keine Einträge"
            description="Für die gewählten Filter liegt noch keine Norm im Verzeichnis vor."
            action={
              <Button variant="ghost" size="sm">
                Filter zurücksetzen
              </Button>
            }
          />
        </div>
      </section>

      {/* 09 · Mainframe-Anzeige */}
      <section aria-label="Mainframe-Anzeige">
        <SectionHeading
          index="09"
          title="Mainframe-Anzeige"
          subtitle="Kopfleisten-Anzeige mit rotierendem Kreis · inhaltsangepasst und stabil ohne Sprung"
        />
        <Panel className="space-y-4">
          <div
            data-theme="dark"
            className="flex flex-wrap items-center gap-4 border-[length:var(--border)] border-line bg-black p-4 text-white"
          >
            <div className="space-y-1.5">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-fg-dim">
                Verbunden
              </p>
              <MainframeStatus
                overrideState={{ status: "connected", latencyMs: 23 }}
              />
            </div>
            <div className="space-y-1.5">
              <p className="font-mono text-[11px] font-bold uppercase tracking-[0.08em] text-fg-dim">
                Getrennt
              </p>
              <MainframeStatus overrideState={{ status: "disconnected" }} />
            </div>
          </div>
          <p className="text-sm text-fg-dim">
            Im verbundenen Zustand dreht der grüne Kreis gleichmäßig; bei
            Verbindungsverlust steht er still und wechselt in die Warnfarbe. Die
            Breite am Desktop richtet sich exakt nach der längsten Meldung ohne
            Leerraum rechts. Auf schmalen Bildschirmen erscheint kompakt nur der
            Ring, die vollständige Meldung öffnet per Tooltip oder Antippen. Bei
            „Bewegung reduzieren“ steht der Kreis still.
          </p>
        </Panel>
      </section>

      {/* 10 · Aufklappbare Bereiche */}
      <section aria-label="Aufklappbare Bereiche">
        <SectionHeading
          index="10"
          title="Aufklappbare Bereiche"
          subtitle="Radix Collapsible als Gruppenkopf (heading) und Reihenleiste (bar)"
        />
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-2">
          <Panel className="min-w-0 space-y-3">
            <Collapsible open={headingOpen} onOpenChange={setHeadingOpen}>
              <div className="space-y-2">
                <div className="flex min-w-0 items-start justify-between gap-2">
                  <CollapsibleTrigger variant="heading">
                    <span className="min-w-0 flex-1">
                      <span className="block wrap-anywhere font-mono text-xl font-bold leading-tight text-accent fx-text-glow">
                        IBSO 1XXX
                        <span className="wrap-anywhere font-sans font-wide text-base font-black uppercase text-fg [text-shadow:none]">
                          {" "}
                          - Grundlagen
                        </span>
                      </span>
                      <span className="mt-1 block text-[11px] font-bold uppercase tracking-[0.1em] text-fg-faint">
                        3 Reihen · 14 Normen
                      </span>
                    </span>
                  </CollapsibleTrigger>
                </div>
                <div className="fx-neonline" aria-hidden="true" />
              </div>
              <CollapsibleContent className="pt-3 text-sm text-fg-dim">
                Kopf-Variante für Hauptgruppen auf der Normtafel. Der Chevron
                dreht sich über den Radix-Zustand ohne Layoutsprung.
              </CollapsibleContent>
            </Collapsible>
          </Panel>

          <div className="min-w-0 border-[length:var(--border)] border-line bg-surface">
            <Collapsible open={barOpen} onOpenChange={setBarOpen}>
              <CollapsibleTrigger variant="bar">
                <span className="shrink-0 font-mono text-sm font-bold whitespace-nowrap text-accent">
                  IBSO 1100
                </span>
                <span className="min-w-0 flex-1 wrap-anywhere font-wide text-[13px] font-extrabold uppercase tracking-[0.04em] text-fg">
                  Grdl. Resourcen Norminisierung
                </span>
                <span className="shrink-0 font-mono text-xs font-bold text-fg-faint">
                  4
                </span>
              </CollapsibleTrigger>
              <CollapsibleContent className="border-t-[length:var(--border)] border-line p-3 text-sm text-fg-dim">
                Leisten-Variante für einklappbare Reihen im Verzeichnis. Lange
                Titel brechen sauber um, ohne die Seitenbreite zu sprengen.
              </CollapsibleContent>
            </Collapsible>
          </div>
        </div>
      </section>

      {/* 11 · Menü, Kennzahlen & Balken */}
      <section aria-label="Menü, Kennzahlen und Balken">
        <SectionHeading
          index="11"
          title="Menü, Kennzahlen & Balken"
          subtitle="Radix Dropdown-Menü mit Viewport-Anpassung, Kennzahlraster und Balkenanzeige"
        />
        <div className="space-y-[var(--space-3)]">
          <div className="grid grid-cols-1 gap-[var(--space-3)] lg:grid-cols-2">
            <Panel className="space-y-[var(--space-2)]">
              <PanelHeader>
                <PanelTitle>Dropdown-Menü</PanelTitle>
              </PanelHeader>
              <div className="flex flex-wrap items-center gap-[var(--space-2)]">
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="default">Aktionen öffnen</Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent>
                    <DropdownMenuLabel>Norm-Vorgänge</DropdownMenuLabel>
                    <DropdownMenuItem
                      onSelect={() =>
                        toast({
                          title: "Norm geprüft",
                          description: "Prüfeintrag im Menü gewählt.",
                        })
                      }
                    >
                      Norm prüfen
                    </DropdownMenuItem>
                    <DropdownMenuItem
                      onSelect={() =>
                        toast({
                          title: "Blueprint exportiert",
                          description: "Exportvorgang gestartet.",
                          variant: "success",
                        })
                      }
                    >
                      Blueprint exportieren
                    </DropdownMenuItem>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem disabled>
                      Archivieren (gesperrt)
                    </DropdownMenuItem>
                  </DropdownMenuContent>
                </DropdownMenu>

                <div
                  data-theme="dark"
                  className="border-[length:var(--border)] border-line bg-black px-[var(--space-2)] py-[var(--space-1)]"
                >
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <NavMenuTrigger active>Kopf-Menü</NavMenuTrigger>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent data-theme="dark">
                      <DropdownMenuLabel>Navigation</DropdownMenuLabel>
                      <DropdownMenuItem active>Übersicht</DropdownMenuItem>
                      <DropdownMenuItem>Detailansicht</DropdownMenuItem>
                    </DropdownMenuContent>
                  </DropdownMenu>
                </div>
              </div>
              <p className="text-sm text-fg-dim">
                Unterstützt Pfeiltasten, Pos1/Ende und Escape mit automatischer
                Fokus-Rückgabe an den Auslöser sowie Viewport-Kollisionsschutz
                bis 320 px Breite.
              </p>
            </Panel>

            <Panel className="space-y-[var(--space-2)]">
              <PanelHeader>
                <PanelTitle>Balkenanzeige</PanelTitle>
              </PanelHeader>
              <div className="space-y-[var(--space-2)]">
                <div className="space-y-[var(--space-1)]">
                  <div className="flex justify-between font-mono text-xs font-bold text-fg-dim">
                    <span>Haupttrasse</span>
                    <span>14 / 20</span>
                  </div>
                  <MeterBar
                    value={14}
                    max={20}
                    accent="orange"
                    ariaLabel="Haupttrasse 14 von 20"
                  />
                </div>
                <div className="space-y-[var(--space-1)]">
                  <div className="flex justify-between font-mono text-xs font-bold text-fg-dim">
                    <span>Sonderbau</span>
                    <span>6 / 20</span>
                  </div>
                  <MeterBar
                    value={6}
                    max={20}
                    accent="blue"
                    ariaLabel="Sonderbau 6 von 20"
                  />
                </div>
                <div className="space-y-[var(--space-1)]">
                  <div className="flex justify-between font-mono text-xs font-bold text-fg-dim">
                    <span>Ohne Zuordnung</span>
                    <span>2 / 20</span>
                  </div>
                  <MeterBar
                    value={2}
                    max={20}
                    accent="neutral"
                    ariaLabel="Ohne Zuordnung 2 von 20"
                  />
                </div>
              </div>
            </Panel>
          </div>

          <Panel className="space-y-[var(--space-2)]">
            <PanelHeader>
              <PanelTitle>Kennzahlraster</PanelTitle>
            </PanelHeader>
            <StatGrid columns={4}>
              <StatItem label="Normen" value={24} />
              <StatItem
                label="Lieblingsreihe"
                value="IBSO 100"
                variant="mono"
              />
              <StatItem label="Freigabe" value="Stufe 4/5" variant="mono" />
              <StatItem label="Status" value="im Dienst" variant="label" />
            </StatGrid>
          </Panel>
        </div>
      </section>

      {/* 12 · Partikel-Engine */}
      <section aria-label="Partikel-Engine">
        <SectionHeading
          index="12"
          title="Partikel-Engine"
          subtitle="Canvas-Überlagerung ohne Mausfang · Token-Farben · automatisches Ende nach 5 s"
        />
        <Panel className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <Button
                variant="primary"
                onClick={() => {
                  setParticleRunId((id) => id + 1);
                  setParticleRunning(true);
                }}
              >
                <Sparkles className="h-4 w-4" strokeWidth={2.25} />
                Vorschau starten (5 s)
              </Button>
              <Badge variant={particleRunning ? "valid" : "neutral"} fixedWidth>
                {particleRunning ? "Läuft" : "Bereit"}
              </Badge>
            </div>
            <p className="font-mono text-xs uppercase text-fg-faint">
              MAX 200 PARTIKEL · DPR ≤ 2 · POINTER-EVENTS: NONE
            </p>
          </div>
          <div
            data-theme="dark"
            className="relative h-56 overflow-hidden border-[length:var(--border)] border-line bg-black p-4 text-white"
          >
            {particleRunning && (
              <ParticleCanvas
                key={particleRunId}
                mode="contained"
                durationMs={5000}
                createScene={createShowcaseParticleScene}
                onComplete={() => setParticleRunning(false)}
              />
            )}
            <div className="relative z-1 flex h-full flex-col justify-between">
              <p className="font-mono text-xs font-bold uppercase tracking-[0.08em] text-neon">
                CANVAS-TESTFELD · UI/PARTICLES
              </p>
              <p className="max-w-lg text-sm text-fg-dim">
                Pausiert bei verstecktem Tab, räumt beim Unmount alle Listener
                und Animation-Frames auf und zeigt bei „Bewegung reduzieren“ ein
                ruhiges Standbild.
              </p>
            </div>
          </div>
        </Panel>
      </section>
    </div>
  );
}
