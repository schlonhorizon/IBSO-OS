import { ALL_TAFEL_IDS, type TafelEntry, type TafelFormat } from "../catalog";
import { TafelCard } from "./tafel-card";

const LONG_NAME = "SCHLONHORIZON";

type InfoEntry = Extract<TafelEntry, { kind: "info" }>;

function info(
  id: string,
  format: TafelFormat,
  fields: Pick<InfoEntry, "title"> & Partial<InfoEntry>,
): InfoEntry {
  return {
    id: `contrib:${id}`,
    kind: "info",
    format,
    tone: "paper",
    isData: true,
    sourceId: "pruefstand",
    ...fields,
  };
}

/** Beispieltafeln mit den längsten Wörtern, die in den Tafeln vorkommen. */
function sampleEntry(id: (typeof ALL_TAFEL_IDS)[number]): TafelEntry {
  switch (id) {
    case "fresh":
      return {
        id,
        format: "s",
        tone: "neon",
        isData: true,
        ibsoId: "IBSO-1234",
        title: "Förderbänderbesichtigungsnorm",
        copyText: "IBSO-1234",
      };
    case "emptygroup":
      return {
        id,
        format: "s",
        tone: "paper",
        isData: true,
        groupCode: 4,
        groupLabel: "IBSO 4XXX",
        href: "/",
      };
    case "mdm":
      return {
        id,
        format: "m",
        tone: "orange",
        isData: true,
        employee: {
          name: LONG_NAME,
          count: 12,
          slug: "schlonhorizon",
          photo: "/team/tom.jpg",
        },
      };
    case "frei":
      return {
        id,
        format: "m",
        tone: "accent",
        isData: true,
        seriesCode: 1000,
        freeCount: 123,
      };
    case "spaghetti":
      return {
        id,
        format: "l",
        tone: "blueprint",
        isData: false,
        href: "/normen",
      };
    case "stempel":
      return { id, format: "l", tone: "stamp", isData: false, href: "/normen" };
    case "lkw":
      return { id, format: "s", tone: "green", isData: false };
    case "drink":
      return { id, format: "s", tone: "yellow", isData: false };
    case "gin":
      return { id, format: "m", tone: "pink", isData: false };
    case "beton":
      return { id, format: "m", tone: "blue", isData: false };
    case "zukunft":
      return { id, format: "m", tone: "gradient", isData: false };
    case "effizient":
      return { id, format: "m", tone: "sky", isData: false };
    case "steel":
      return { id, format: "l", tone: "stripes", isData: false };
    case "arbeit":
      return { id, format: "l", tone: "dots", isData: false };
    case "meldung":
      return { id, format: "l", tone: "alert", isData: false };
    case "ueberstunden":
      return { id, format: "l", tone: "dusk", isData: false };
    case "wochenende":
      return { id, format: "m", tone: "belt", isData: false };
    case "flxwdns":
      return { id, format: "s", tone: "form", isData: false };
    case "strom99":
      return { id, format: "m", tone: "warn", isData: false };
    case "hohoho":
      return { id, format: "l", tone: "snow", isData: false };
    case "fuerdich":
      return { id, format: "m", tone: "sunny", isData: false };
    case "supervisor":
      return { id, format: "l", tone: "notice", isData: false };
    case "aufzug":
      return { id, format: "l", tone: "forbid", isData: false };
    case "normiert":
      return { id, format: "m", tone: "normiert", isData: false };
    case "weihnacht":
      return { id, format: "l", tone: "weihnacht", isData: false };
    case "kekse":
      return { id, format: "m", tone: "kekse", isData: false };
    case "gruender":
      return { id, format: "l", tone: "gruender", isData: false };
    case "galaxie":
      return { id, format: "m", tone: "galaxie", isData: false };
    case "muenzhandel":
      return { id, format: "m", tone: "muenzhandel", isData: false };
  }
}

const INFO_SAMPLES: readonly InfoEntry[] = [
  info("mitgehoert", "s", {
    tone: "neon",
    kicker: "Mitgehört",
    title:
      "„Die Förderbänderbesichtigung findet leider ohne Besichtigung statt, bitte nicht stören.“",
  }),
  info("herrenlos-s", "s", {
    kicker: "Herrenlose Bauwerke",
    value: "1234",
    title: "Herrenlose Bauwerke warten auf Abriss.",
  }),
  info("kraftwerk-s", "s", {
    title: "Kraftwerk 1 ist in Betrieb.",
    text: "Glückwunsch, Schlonhorizon.",
  }),
  info("herrenlos-m", "m", {
    tone: "orange",
    kicker: "Herrenlose Bauwerke",
    value: "1234",
    title: "Herrenlose Bauwerke: Abrissmeister gesucht.",
    text: "Besichtigung nach Absprache, Förderbänder inklusive.",
    href: "/spielstand",
  }),
  info("kraftwerk-m", "m", {
    tone: "sunny",
    kicker: "Neu in Betrieb",
    title: "Kraftwerk 1 ist in Betrieb.",
    text: "Glückwunsch, Schlonhorizon.",
  }),
  info("kapazitaet-l", "l", {
    kicker: "Freie Kapazität",
    value: "460",
    title: "Gewaltig Langes Betonwerk Nord hat noch 460 Beton pro Minute frei.",
    text: "Jetzt buchen. Besichtigung nach Absprache.",
    href: "/werke/1",
  }),
  info("herrenlos-l", "l", {
    tone: "neon",
    kicker: "Herrenlose Bauwerke",
    value: "1234",
    title: "Förderbänderbesichtigung",
    text: "Kraftwerk 1: Besichtigung, Abrissmeisterschaft und Normenprüfung.",
  }),
];

/** Alle Tafeln in der schmalsten Mastbreite, unabhängig vom Fenster (Prüfung auf Wortbrüche). */
export function TafelPruefstand() {
  const entries: TafelEntry[] = [
    ...ALL_TAFEL_IDS.map(sampleEntry),
    ...INFO_SAMPLES,
  ];
  return (
    <section className="tafel-pruefstand tafel-world" aria-label="Tafeln">
      <h1 className="tafel-pruefstand__title">Tafel-Prüfstand</h1>
      <div className="tafel-pruefstand__grid">
        {entries.map((entry) => (
          <div
            key={entry.id}
            className={`tafel-mast__slot tafel-mast__slot--${entry.format} tafel-pruefstand__slot`}
            data-pruefstand-tafel={entry.id}
            data-pruefstand-format={entry.format}
          >
            <TafelCard
              entry={entry}
              showGlare={false}
              showBar={false}
              flickerKey={0}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
