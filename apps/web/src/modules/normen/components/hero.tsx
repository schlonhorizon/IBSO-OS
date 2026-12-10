import { useState } from "react";
import { Link } from "react-router";
import { Button } from "../../../ui";

/** Ziel des Knopfs „+ Neue Hauptgruppe“: die Normtafel öffnet dann den Dialog. */
export const NEW_GROUP_PATH = "/normen?hauptgruppe=neu";

/**
 * Video-Kopf der Startseite (Hub-Slot `hub.hero`). Hintergrund: Foto als
 * Rückfall, darüber das Video (entfällt bei `prefers-reduced-motion` und bei
 * Ladefehler), darüber die Abdunklung.
 */
export function NormenHero() {
  const [videoFailed, setVideoFailed] = useState(false);

  return (
    <section
      data-theme="dark"
      data-normen-hero=""
      className="relative isolate -mt-10 flex min-h-[420px] flex-col justify-end overflow-hidden border-[length:var(--border-mid)] border-t-0 border-neon bg-black px-5 pt-12 pb-8 text-white fx-glow sm:min-h-[460px] sm:px-8 sm:pt-14 sm:pb-9"
    >
      <img
        src="/hq.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-20 h-full w-full object-cover object-[62%_58%]"
      />
      {!videoFailed && (
        <video
          autoPlay
          muted
          loop
          playsInline
          preload="auto"
          poster="/hero-poster.jpg"
          tabIndex={-1}
          onError={() => setVideoFailed(true)}
          className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover motion-reduce:hidden"
        >
          <source src="/hero.mp4" type="video/mp4" />
        </video>
      )}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 fx-hero-shade md:fx-hero-shade-wide"
      />

      <div className="relative max-w-2xl space-y-3">
        <p className="inline-flex items-center border-l-[length:var(--stripe)] border-l-orange bg-black px-2.5 py-1 font-mono text-xs font-bold uppercase tracking-[0.1em] text-neon">
          IBSO-Hauptquartier
        </p>
        <h2 className="font-wider text-3xl font-black uppercase leading-[0.95] tracking-[-0.02em] text-white fx-text-glow sm:text-6xl">
          Das Normsystem für echte Macher!
        </h2>
        <p className="max-w-xl text-base text-white sm:text-lg">
          Jetzt neu: IBSO-OS! Alle Normen plus Fabrikplaner, Werksregister,
          Social Media, Shop, Statistiken und mehr in einem System!
        </p>
        <div className="flex flex-wrap gap-3 pt-2">
          <Button variant="primary" asChild>
            <Link to="/neu">+ Neue Norm</Link>
          </Button>
          <Button
            variant="ghost"
            className="border-white/60 bg-black text-white hover:border-neon hover:fx-glow"
            asChild
          >
            <Link to={NEW_GROUP_PATH}>+ Neue Hauptgruppe</Link>
          </Button>
        </div>
      </div>
    </section>
  );
}
