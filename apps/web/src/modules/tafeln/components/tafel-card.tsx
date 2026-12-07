import type { ReactNode } from "react";
import { Link } from "react-router";
import { cn } from "../../../ui";
import type { TafelEntry } from "../catalog";
import {
  AlertPictogram,
  BeltPictogram,
  ClockPictogram,
  CubePictogram,
  HollyPictogram,
  JugPictogram,
  RadiationPictogram,
  StampPictogram,
  StarPictogram,
  SteelPictogram,
  ThumbPictogram,
  TruckPictogram,
} from "../icons";
import { useTafeln } from "../state";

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
} {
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
            <span className="tafel__kicker">Normen im Verzeichnis →</span>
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
            <span className="tafel__kicker">+ Neue Norm</span>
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
  const { className, body } = renderInnerContent(entry);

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

  if (entry.id === "fresh") {
    return (
      <button
        type="button"
        className={className}
        data-tafel-id={entry.id}
        title="Bauplanname kopieren"
        onClick={() => {
          void copyBlueprint(entry.copyText);
          onInteract?.();
        }}
      >
        {body}
        {overlays}
      </button>
    );
  }

  if (
    entry.id === "emptygroup" ||
    entry.id === "frei" ||
    entry.id === "spaghetti" ||
    entry.id === "stempel"
  ) {
    return (
      <Link
        to={entry.href}
        className={className}
        data-tafel-id={entry.id}
        onClick={onInteract}
      >
        {body}
        {overlays}
      </Link>
    );
  }

  if (entry.id === "mdm") {
    return (
      <Link
        to={entry.employee.href}
        className={className}
        data-tafel-id={entry.id}
        onClick={onInteract}
      >
        {body}
        {overlays}
      </Link>
    );
  }

  return (
    <div className={className} data-tafel-id={entry.id}>
      {body}
      {overlays}
    </div>
  );
}
