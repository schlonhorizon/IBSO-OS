import { Sparkles, X } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { Button } from "../../ui";
import { getLoginEffect } from "./effects";

function useEscape(onEscape: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onEscape();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
    };
  }, [onEscape]);
}

/** Haken „Nicht mehr anzeigen“: speichert sofort, damit nichts verloren geht. */
function HideCheckbox({
  onHideChange,
  disabled,
}: {
  onHideChange: (hide: boolean) => void;
  disabled?: boolean;
}) {
  const id = useId();
  const [hide, setHide] = useState(false);
  return (
    <label htmlFor={id} className="coin-personal-check">
      <input
        id={id}
        type="checkbox"
        className="coin-personal-checkbox"
        checked={hide}
        disabled={disabled}
        onChange={(event) => {
          setHide(event.target.checked);
          onHideChange(event.target.checked);
        }}
      />
      <span>Nicht mehr anzeigen</span>
    </label>
  );
}

/** Einmaliger Effekt: blockierendes Vollbild-Popup wie bisher. */
export function LoginEffectOverlay({
  effectId,
  onDismiss,
  onHideChange,
  pending,
}: {
  effectId: string;
  onDismiss: () => void;
  onHideChange: (hide: boolean) => void;
  pending?: boolean;
}) {
  const effect = getLoginEffect(effectId);
  const EffectComponent = effect.Component;
  useEscape(onDismiss);

  return (
    <div
      className="coin-confetti-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={effect.ariaLabel}
    >
      <EffectComponent onComplete={onDismiss} />
      <div className="coin-confetti-card space-y-4">
        <div className="flex items-center justify-center gap-2 font-mono text-xs font-bold uppercase tracking-[0.14em] text-neon">
          <Sparkles className="h-4 w-4" strokeWidth={2.25} aria-hidden="true" />
          <span>{effect.kicker}</span>
        </div>
        <h2 className="text-3xl font-black font-wider uppercase text-white">
          {effect.heading}
        </h2>
        <p className="text-sm text-fg-dim">{effect.description}</p>
        <div className="flex justify-center">
          <HideCheckbox onHideChange={onHideChange} disabled={pending} />
        </div>
        <div className="pt-2">
          <Button variant="primary" onClick={onDismiss}>
            Weiter zum Dienst
          </Button>
        </div>
      </div>
    </div>
  );
}

/**
 * Dauerhafter Effekt: Die Animation läuft ohne Sperre über der Seite, dazu
 * kommt ein kleiner Hinweis. Kein Fokusraub, Escape und Klick schließen ihn.
 */
export function LoginEffectNotice({
  effectId,
  onDismiss,
  onHideChange,
  pending,
}: {
  effectId: string;
  onDismiss: () => void;
  onHideChange: (hide: boolean) => void;
  pending?: boolean;
}) {
  const effect = getLoginEffect(effectId);
  const EffectComponent = effect.Component;
  const [playing, setPlaying] = useState(true);
  useEscape(onDismiss);

  return (
    <>
      {playing && (
        <div className="coin-effect-layer" aria-hidden="true">
          <EffectComponent onComplete={() => setPlaying(false)} />
        </div>
      )}
      <div
        className="coin-effect-notice"
        data-theme="dark"
        role="status"
        aria-label={effect.ariaLabel}
      >
        <div className="coin-effect-notice-row">
          <Sparkles
            className="coin-notice-icon"
            strokeWidth={2.25}
            aria-hidden="true"
          />
          <p className="coin-notice-text">{effect.heading}</p>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Hinweis schließen"
            onClick={onDismiss}
          >
            <X className="h-4 w-4" strokeWidth={2.5} aria-hidden="true" />
          </Button>
        </div>
        <HideCheckbox onHideChange={onHideChange} disabled={pending} />
      </div>
    </>
  );
}
