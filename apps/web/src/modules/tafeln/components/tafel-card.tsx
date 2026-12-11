import { Trophy } from "lucide-react";
import { Fragment, type ReactNode, type RefObject } from "react";
import { Link } from "react-router";
import { cn } from "../../../ui";
import {
  GAG_TEXTS,
  resolveTafelEntryOrFallback,
  type TafelEntry,
} from "../catalog";
import {
  AlertPictogram,
  ArrowPictogram,
  BeltPictogram,
  CheckStampPictogram,
  ClockPictogram,
  CoinPictogram,
  CookiePictogram,
  CubePictogram,
  ForbidElevatorPictogram,
  HollyPictogram,
  JugPictogram,
  QuestionPictogram,
  RadiationPictogram,
  StampPictogram,
  StarPictogram,
  SteelPictogram,
  SunPictogram,
  ThumbPictogram,
  TruckPictogram,
  WarnZapPictogram,
} from "../icons";
import { useTafeln } from "../state";
import {
  infoContentFromContribution,
  renderInfoTafelContent,
} from "./tafel-info";
import { renderCustomTafelContent } from "./tafel-preview";
import { useFitWords } from "./use-fit-words";

const SNOWFLAKES = [
  "f1",
  "f2",
  "f3",
  "f4",
  "f5",
  "f6",
  "f7",
  "f8",
  "f9",
  "f10",
];
const GAG_SNOWFLAKES = SNOWFLAKES.slice(0, 6);
const GLITTER = ["g1", "g2", "g3", "g4", "g5"];

export interface TafelCardProps {
  entry: TafelEntry;
  glareClass?: string;
  showGlare?: boolean;
  barClass?: string;
  barKey?: number;
  showBar?: boolean;
  flickerKey?: number;
  onFlickerEnd?: () => void;
  onInteract?: () => void;
}

function renderInnerContent(entry: TafelEntry): {
  className: string;
  body: ReactNode;
  attrs?: Record<string, string>;
} {
  if ("kind" in entry) {
    if (entry.kind === "info") {
      const rendered = renderInfoTafelContent(
        infoContentFromContribution({ ...entry, kind: "info" }),
      );
      return {
        ...rendered,
        attrs: {
          "data-tafel-kind": "info",
          "data-tafel-format": entry.format,
          "data-tafel-tone": entry.tone,
          "data-tafel-source": entry.sourceId,
        },
      };
    }
    if (entry.kind === "custom") {
      const rendered = renderCustomTafelContent({
        format: entry.format,
        text: entry.text,
        buyerName: entry.buyerName,
        design: entry.design,
      });
      return {
        ...rendered,
        attrs: {
          "data-tafel-kind": "custom",
          "data-tafel-format": entry.format,
          "data-tafel-color": entry.design.color,
          "data-tafel-pattern": entry.design.pattern,
          "data-tafel-icon": entry.design.icon,
        },
      };
    }

    return {
      className: "tafel tafel--neon tafel--ranking tafel--stack",
      attrs: {
        "data-tafel-kind": "ranking",
        "data-tafel-format": entry.format,
      },
      body: (
        <>
          <span className="tafel__head">
            <span className="tafel__kicker">{entry.kicker}</span>
            <Trophy
              className="tafel-ranking__trophy"
              strokeWidth={2.25}
              aria-hidden="true"
            />
          </span>
          <span className="tafel-ranking__title">{entry.title}</span>
          <ol className="tafel-ranking__list">
            {entry.rows.slice(0, 5).map((row) => (
              <li
                key={`${row.rank}-${row.slug ?? row.name}`}
                className="tafel-ranking__row"
              >
                <span className="tafel-ranking__rank">#{row.rank}</span>
                <span className="tafel-ranking__name">{row.name}</span>
                <span className="tafel-ranking__value">{row.value}</span>
              </li>
            ))}
          </ol>
          {entry.href && (
            <span className="tafel__kicker">Alle Stände ansehen →</span>
          )}
        </>
      ),
    };
  }
  switch (entry.id) {
    case "lkw":
      return {
        className: "tafel tafel--green tafel--row",
        body: (
          <>
            <span className="tafel__iconbox">
              <TruckPictogram />
            </span>
            <p className="tafel__txt tafel__txt--caps tafel__txt--glow">
              Für mehr LKWs! Gegen die LKW-Hater!
            </p>
          </>
        ),
      };
    case "drink":
      return {
        className: "tafel tafel--yellow tafel--row",
        body: (
          <>
            <span className="tafel__icon tafel__icon--52">
              <ThumbPictogram />
            </span>
            <p className="tafel__txt tafel__txt--20">
              Don&apos;t drink and drive!
            </p>
          </>
        ),
      };
    case "fresh":
      return {
        className: "tafel tafel--neon tafel--stack",
        body: (
          <>
            <span className="tafel__kicker">Frisch genormt</span>
            <span className="tafel__id">{entry.ibsoId}</span>
            <span className="tafel__txt tafel__txt--clip">
              {entry.title}. Jetzt kopieren →
            </span>
          </>
        ),
      };
    case "emptygroup":
      return {
        className: "tafel tafel--paper tafel--stack tafel--center",
        body: (
          <>
            <span className="tafel__id tafel__id--dark">
              {entry.groupLabel}
            </span>
            <span className="tafel__txt">
              Diese Fläche ist frei. Wie eure Hauptgruppe.
            </span>
          </>
        ),
      };
    case "mdm": {
      const { employee } = entry;
      const isLongName = employee.name.length > (employee.photo ? 5 : 7);
      return {
        className: "tafel tafel--orange tafel--stack",
        body: (
          <>
            <span className="tafel__head">
              <span className="tafel__kicker">Mitarbeiter des Monats</span>
              <span className="tafel__icon tafel__icon--28">
                <StarPictogram />
              </span>
            </span>
            <span className="tafel__who">
              {employee.photo && (
                <img className="tafel__avatar" src={employee.photo} alt="" />
              )}
              <span
                className={cn("tafel__big", isLongName && "tafel__big--long")}
              >
                {employee.name}
              </span>
            </span>
            <span className="tafel__txt">
              {employee.count} {employee.count === 1 ? "Norm" : "Normen"}{" "}
              angelegt.
              <br />
              Applaus.
            </span>
          </>
        ),
      };
    }
    case "gin":
      return {
        className: "tafel tafel--pink tafel--col",
        body: (
          <>
            <span className="tafel__icon tafel__icon--56">
              <JugPictogram />
            </span>
            <p className="tafel__txt tafel__txt--18 tafel__txt--outline">
              Probier den neuen Gin Tonic mit Eis! Nur bei der FixBrauerei.
            </p>
          </>
        ),
      };
    case "beton":
      return {
        className: "tafel tafel--blue tafel--col",
        body: (
          <>
            <span className="tafel__icon tafel__icon--52">
              <CubePictogram />
            </span>
            <p className="tafel__txt tafel__txt--22 tafel__txt--caps tafel__txt--glow">
              Beton gefällig? Bald als IBSO-Norm.
            </p>
          </>
        ),
      };
    case "zukunft":
      return {
        className: "tafel tafel--gradient tafel--col",
        body: (
          <>
            <span className="tafel__icon tafel__icon--holly">
              <HollyPictogram />
            </span>
            <p className="tafel__txt tafel__txt--20 tafel__txt--glow">
              Für eine bessere Zukunft. Ob ihr wollt oder nicht.
            </p>
          </>
        ),
      };
    case "effizient":
      return {
        className: "tafel tafel--sky tafel--col",
        body: (
          <>
            <span className="tafel__icon tafel__icon--60">
              <RadiationPictogram />
            </span>
            <p className="tafel__txt tafel__txt--19 tafel__txt--glow">
              Warum effizient sein, wenn IBSO noch effizienter sein kann?
            </p>
          </>
        ),
      };
    case "frei":
      return {
        className: "tafel tafel--accent tafel--stack",
        body: (
          <>
            <span className="tafel__kicker">Reihe {entry.seriesCode}</span>
            <span className="tafel__big tafel__big--num">
              {entry.freeCount}
            </span>
            <span className="tafel__txt">
              {entry.freeCount === 1 ? (
                <>
                  Nummer frei.
                  <br />
                  Letzte Chance.
                </>
              ) : (
                <>
                  Nummern frei.
                  <br />
                  Solange der Vorrat reicht.
                </>
              )}
            </span>
          </>
        ),
      };
    case "steel":
      return {
        className: "tafel tafel--stripes tafel--col tafel--center",
        body: (
          <>
            <span className="tafel__icon tafel__icon--steel">
              <SteelPictogram />
            </span>
            <p className="tafel__txt tafel__txt--steel">
              Für
              <br />
              stahlharte
              <br />
              Typen:
              <br />
              IBSO Steel
            </p>
          </>
        ),
      };
    case "arbeit":
      return {
        className: "tafel tafel--dots tafel--col tafel--center",
        body: (
          <p className="tafel__txt tafel__txt--claim">
            Deine Arbeit.
            <br />
            Unser Erfolg.
            <br />
            <span>IBSO.</span>
          </p>
        ),
      };
    case "spaghetti":
      return {
        className: "tafel tafel--blueprint tafel--col tafel--center",
        body: (
          <>
            <span className="tafel__icon tafel__icon--belt">
              <BeltPictogram />
            </span>
            <span className="tafel__txt tafel__txt--big">
              Förderband-Spaghetti?
            </span>
            <span className="tafel__txt tafel__txt--big tafel__txt--neon">
              Nicht mit uns.
            </span>
            {entry.href && (
              <span className="tafel__kicker">Normen im Verzeichnis →</span>
            )}
          </>
        ),
      };
    case "meldung":
      return {
        className: "tafel tafel--alert tafel--col tafel--center",
        body: (
          <>
            <span className="tafel__icon tafel__icon--76">
              <AlertPictogram />
            </span>
            <p className="tafel__txt tafel__txt--big tafel__txt--caps">
              Abweichungen von der Norm werden gemeldet.
            </p>
            <p className="tafel__txt">Danke für Ihr Verständnis.</p>
          </>
        ),
      };
    case "stempel":
      return {
        className: "tafel tafel--stamp tafel--col tafel--center",
        body: (
          <>
            <span className="tafel__icon tafel__icon--stamp">
              <StampPictogram />
            </span>
            <span className="tafel__txt tafel__txt--big">
              Heute schon genormt?
            </span>
            {entry.href && <span className="tafel__kicker">+ Neue Norm</span>}
          </>
        ),
      };
    case "ueberstunden":
      return {
        className: "tafel tafel--dusk tafel--col tafel--center",
        body: (
          <>
            <span className="tafel__icon tafel__icon--60 tafel__icon--neon">
              <ClockPictogram />
            </span>
            <p className="tafel__txt tafel__txt--big">
              Überstunden sind eine Investition in deine Zukunft.
            </p>
            <p className="tafel__txt tafel__txt--neon">Vor allem in unsere.</p>
          </>
        ),
      };
    case "wochenende":
      return {
        className: "tafel tafel--belt tafel--col tafel--center",
        body: (
          <>
            <span className="tafel__belt" aria-hidden="true" />
            <p className="tafel__txt tafel__txt--belt">
              Förderbänder kennen kein Wochenende. Warum verlangst du dann eins?
            </p>
            <span className="tafel__belt" aria-hidden="true" />
          </>
        ),
      };
    case "flxwdns":
      return {
        className: "tafel tafel--form tafel--stack",
        body: (
          <>
            <p className="tafel__txt tafel__txt--form">
              Heißt es jetzt FlxwDNS oder DNSFlxw? Niemand weiß!
            </p>
            <span className="tafel__formstamp">UNGEKLÄRT</span>
          </>
        ),
      };
    case "strom99":
      return {
        className: "tafel tafel--warn tafel--col tafel--center",
        body: (
          <>
            <span className="tafel__icon tafel__icon--zap">
              <WarnZapPictogram />
            </span>
            <p className="tafel__txt tafel__txt--20">
              Kein Strom? Die Ursache ist zu 99 % FlxwDNS.
            </p>
          </>
        ),
      };
    case "hohoho":
      return {
        className: "tafel tafel--snow tafel--col tafel--center",
        body: (
          <>
            <img
              className="tafel__photo"
              src="/team/rudolf.jpg"
              alt="Schneemann mit Schal"
            />
            <p className="tafel__txt tafel__txt--ho">Ho, Ho, Ho</p>
            <span className="tafel__snow" aria-hidden="true">
              {SNOWFLAKES.map((id) => (
                <span key={id} className="tafel__flake" />
              ))}
              {GLITTER.map((id) => (
                <span key={id} className="tafel__glitter" />
              ))}
            </span>
          </>
        ),
      };
    case "fuerdich":
      return {
        className: "tafel tafel--sunny tafel--row",
        body: (
          <>
            <span className="tafel__icon tafel__icon--sun">
              <SunPictogram />
            </span>
            <p className="tafel__txt tafel__txt--20">
              IBSO ist für dich da!{" "}
              <small className="tafel__fine">Nur solange du arbeitest.</small>
            </p>
          </>
        ),
      };
    case "supervisor":
      return {
        className: "tafel tafel--notice tafel--col",
        body: (
          <>
            <span className="tafel__notice-head">Aushang</span>
            <span className="tafel__icon tafel__icon--question">
              <QuestionPictogram />
            </span>
            <p className="tafel__txt tafel__txt--notice">
              <span className="tafel__line tafel__line--nowrap">Probleme?</span>{" "}
              <span className="tafel__line tafel__line--nowrap">
                Wie machen wa&apos;s?
              </span>{" "}
              <span className="tafel__line">
                Bei Fragen an den Supervisor wenden.
              </span>
            </p>
            <span className="tafel__icon tafel__icon--arrow">
              <ArrowPictogram />
            </span>
          </>
        ),
      };
    case "aufzug":
      return {
        className: "tafel tafel--forbid tafel--col tafel--center",
        body: (
          <>
            <span className="tafel__icon tafel__icon--forbid">
              <ForbidElevatorPictogram />
            </span>
            <p className="tafel__txt tafel__txt--forbid">
              Der Spaceelevator darf nicht zu Vergnügungszwecken verwendet
              werden.
            </p>
          </>
        ),
      };
    case "normiert": {
      const t = GAG_TEXTS.normiert;
      return {
        className: "tafel tafel--normiert tafel--stack",
        body: (
          <>
            <span className="tafel__head">
              <span className="tafel__kicker">{t.kicker}</span>
              <span className="tafel__icon tafel__icon--normiert">
                <CheckStampPictogram />
              </span>
            </span>{" "}
            <span className="tafel__txt tafel__txt--small">{t.text}</span>{" "}
            <span className="tafel__headline">{t.headline}</span>
          </>
        ),
      };
    }
    case "weihnacht": {
      const t = GAG_TEXTS.weihnacht;
      return {
        className: "tafel tafel--weihnacht tafel--stack",
        body: (
          <>
            <span className="tafel__head tafel__head--gap">
              <span className="tafel__kicker tafel__kicker--band">
                {t.kicker}
              </span>
              <span className="tafel__icon tafel__icon--hollysm">
                <HollyPictogram />
              </span>
            </span>{" "}
            <span className="tafel__txt tafel__txt--small">{t.text}</span>{" "}
            <span className="tafel__headline">{t.headline}</span>{" "}
            <span className="tafel__lines">
              {t.akas.map((aka, index) => (
                <Fragment key={aka}>
                  {index > 0 && " "}
                  <span className="tafel__txt tafel__txt--mid">{aka}</span>
                </Fragment>
              ))}
            </span>
            <span className="tafel__snow" aria-hidden="true">
              {GAG_SNOWFLAKES.map((id) => (
                <span key={id} className="tafel__flake" />
              ))}
            </span>
          </>
        ),
      };
    }
    case "kekse": {
      const t = GAG_TEXTS.kekse;
      return {
        className: "tafel tafel--kekse tafel--stack",
        body: (
          <>
            <span className="tafel__head">
              <span className="tafel__kicker">{t.kicker}</span>
              <span className="tafel__icon tafel__icon--kekse">
                <CookiePictogram />
              </span>
            </span>{" "}
            <span className="tafel__headline tafel__headline--kekse">
              {t.headline}
            </span>{" "}
            <span className="tafel__txt tafel__txt--mid tafel__txt--kekse">
              {t.text}
            </span>
          </>
        ),
      };
    }
    case "gruender": {
      const t = GAG_TEXTS.gruender;
      return {
        className: "tafel tafel--gruender tafel--stack",
        body: (
          <>
            <span className="tafel__head">
              <span className="tafel__kicker">{t.kicker}</span>
              <span className="tafel__icon tafel__icon--gruender">
                <StarPictogram />
              </span>
            </span>{" "}
            <span className="tafel__txt tafel__txt--small">{t.text}</span>{" "}
            <span className="tafel__headline">{t.headline}</span>{" "}
            <span className="tafel__txt tafel__txt--mid">{t.sub}</span>{" "}
            <span className="tafel__txt tafel__txt--small">{t.fine}</span>
          </>
        ),
      };
    }
    case "galaxie": {
      const t = GAG_TEXTS.galaxie;
      return {
        className: "tafel tafel--galaxie tafel--stack",
        body: (
          <>
            <span className="tafel__kicker">{t.kicker}</span>{" "}
            <span className="tafel__headline">{t.headline}</span>{" "}
            <span className="tafel__txt tafel__txt--mid tafel__txt--galaxie">
              {t.sub}
            </span>
          </>
        ),
      };
    }
    case "muenzhandel": {
      const t = GAG_TEXTS.muenzhandel;
      return {
        className: "tafel tafel--muenzhandel tafel--stack",
        body: (
          <>
            <span className="tafel__head">
              <span className="tafel__kicker">{t.kicker}</span>
              <span className="tafel__icon tafel__icon--muenze">
                <CoinPictogram />
              </span>
            </span>{" "}
            <span className="tafel__headline">{t.headline}</span>{" "}
            <span className="tafel__gagstamp">{t.stamp}</span>
          </>
        ),
      };
    }
  }
}

export function TafelCard({
  entry,
  glareClass,
  showGlare = true,
  barClass = "tafel__bar--12s",
  barKey = 0,
  showBar = true,
  flickerKey = 0,
  onFlickerEnd,
  onInteract,
}: TafelCardProps) {
  const { copyBlueprint, reducedMotion } = useTafeln();
  const displayEntry = resolveTafelEntryOrFallback(entry);
  const { className, body, attrs } = renderInnerContent(displayEntry);
  const fitRef = useFitWords<HTMLElement>();

  const overlays = (
    <>
      {showGlare && (
        <span className={cn("tafel__glare", glareClass)} aria-hidden="true" />
      )}
      {showBar && !reducedMotion && (
        <span
          key={barKey}
          className={cn("tafel__bar", barClass)}
          aria-hidden="true"
        />
      )}
      {flickerKey > 0 && !reducedMotion && (
        <span
          key={`flash-${flickerKey}`}
          className="tafel__flash"
          aria-hidden="true"
          onAnimationEnd={onFlickerEnd}
        />
      )}
    </>
  );

  if (displayEntry.id === "fresh") {
    return (
      <button
        type="button"
        ref={fitRef as RefObject<HTMLButtonElement>}
        className={className}
        data-tafel-id={displayEntry.id}
        title="Bauplanname kopieren"
        onClick={() => {
          void copyBlueprint(displayEntry.copyText);
          onInteract?.();
        }}
      >
        {body}
        {overlays}
      </button>
    );
  }

  const href =
    displayEntry.id === "mdm"
      ? displayEntry.employee.href
      : "href" in displayEntry
        ? displayEntry.href
        : undefined;

  if (href) {
    return (
      <Link
        to={href}
        ref={fitRef as RefObject<HTMLAnchorElement>}
        className={className}
        data-tafel-id={displayEntry.id}
        {...attrs}
        onClick={onInteract}
      >
        {body}
        {overlays}
      </Link>
    );
  }

  return (
    <div
      className={className}
      ref={fitRef as RefObject<HTMLDivElement>}
      data-tafel-id={displayEntry.id}
      {...attrs}
    >
      {body}
      {overlays}
    </div>
  );
}
