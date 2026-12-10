import { type ResetArea, resetAreas, resetConfirmation } from "@ibso/shared";
import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Button, Field, Input } from "../../ui";
import { AuthError, resetGame } from "../api";
import { notifyGameReset } from "../game-reset";

const labels: Record<ResetArea, string> = {
  coins: "Coins und Shop",
  feed: "Feed",
  norms: "Normen",
  werke: "Werksregister",
  all: "Alles zurücksetzen",
};
const descriptions: Record<ResetArea, string> = {
  coins:
    "Entfernt Buchungen, Inventar samt persönlichen Eingaben, gekaufte Tafeln, Konfetti und Anwesenheitszähler.",
  feed: "Entfernt Beiträge, Antworten, Erwähnungen und Reaktionen.",
  norms:
    "Löscht alle Normen, Reihen und Hauptgruppen-Namen. Eine Wiederherstellung erfordert die Datenbanksicherung.",
  werke:
    "Löscht alle Werke samt Rezepten, Lieferungen und Titelbildern. Eine Wiederherstellung erfordert die Datenbanksicherung.",
  all: "Setzt Coins, Shop, gekaufte Tafeln, Buchungen, Inventar, Zähler und Feed komplett auf Startwerte zurück und löscht das Werksregister samt Titelbildern. Normen, Profile, PINs und Akten bleiben erhalten.",
};

export function ResetForm() {
  const client = useQueryClient();
  const [area, setArea] = useState<ResetArea>();
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState("");

  return (
    <section className="space-y-4 border-[length:var(--border-mid)] border-danger p-4">
      <p className="font-bold text-danger">
        Achtung: Die ausgewählten Daten werden gelöscht.
      </p>
      <p>
        Profile, PINs und Akten bleiben erhalten. Vor jedem Zurücksetzen wird
        die Datenbank gesichert.
      </p>
      <div className="grid gap-2">
        {resetAreas.map((value) => (
          <Button
            key={value}
            variant="danger"
            disabled={busy}
            aria-pressed={area === value}
            onClick={() => {
              setArea(value);
              setWord("");
              setError("");
            }}
          >
            {labels[value]}
          </Button>
        ))}
      </div>
      {area && (
        <form
          className="space-y-3"
          onSubmit={async (event) => {
            event.preventDefault();
            if (busy || word !== resetConfirmation(area)) return;
            setBusy(true);
            setError("");
            try {
              const result = await resetGame(area, word);
              setReceipt(
                `${labels[area]} zurückgesetzt. Zur Wiederherstellung die Datenbank aus dieser Sicherung einspielen: ${result.backupPath}`,
              );
              setArea(undefined);
              setWord("");
              await client.invalidateQueries();
              notifyGameReset(area);
            } catch (e) {
              setError(
                e instanceof AuthError
                  ? e.message
                  : "Der Server ist nicht erreichbar. Bitte den Spielstand prüfen.",
              );
            } finally {
              setBusy(false);
            }
          }}
        >
          <p>{descriptions[area]}</p>
          <Field
            htmlFor="reset-word"
            label={`Zur Bestätigung „${resetConfirmation(area)}“ eingeben`}
          >
            <Input
              id="reset-word"
              autoComplete="off"
              disabled={busy}
              value={word}
              onChange={(event) => setWord(event.target.value)}
            />
          </Field>
          <Button
            type="submit"
            variant="danger"
            disabled={busy || word !== resetConfirmation(area)}
          >
            Jetzt zurücksetzen
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {error}
        </p>
      )}
      {receipt && <output className="block wrap-anywhere">{receipt}</output>}
    </section>
  );
}
