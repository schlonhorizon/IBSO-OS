import { useEffect, useEffectEvent } from "react";
import { Button } from "../../ui";

const systemMessages = [
  "VERBINDE MIT MAINFRAME FFM-01 …",
  "NORMENREGISTER GELADEN",
  "RUDOLF · KÜHLUNG AKTIV",
];

export function Boot({ onFinish }: { onFinish: () => void }) {
  const finish = useEffectEvent(onFinish);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setTimeout> | undefined;
    function scheduleFinish() {
      clearTimeout(timer);
      if (!motion.matches) {
        const time = getComputedStyle(
          document.documentElement,
        ).getPropertyValue("--boot-duration-ms");
        timer = setTimeout(finish, Number.parseFloat(time) || 3600);
      }
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
      }
      finish();
    }
    scheduleFinish();
    motion.addEventListener("change", scheduleFinish);
    window.addEventListener("keydown", handleKey);
    return () => {
      clearTimeout(timer);
      motion.removeEventListener("change", scheduleFinish);
      window.removeEventListener("keydown", handleKey);
    };
  }, []);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: The boot screen already listens for keydown on window.
    <main
      data-theme="dark"
      className="boot-screen grid min-h-dvh place-items-center bg-black p-4"
      onClick={onFinish}
    >
      <section
        className="boot-terminal w-full max-w-[var(--boot-width)] border-[length:var(--border)] border-line bg-surface"
        aria-labelledby="boot-title"
      >
        <div className="boot-rail" aria-hidden="true" />
        <div className="boot-content p-4 sm:p-8">
          <h1
            id="boot-title"
            className="boot-brand font-wider"
            aria-label="IBSO-OS"
          >
            <span aria-hidden="true" className="boot-wordmark">
              IBSO
            </span>
            <span aria-hidden="true" className="boot-system">
              OS
            </span>
          </h1>
          <ul className="boot-transcript" aria-label="Systemmeldungen">
            {systemMessages.map((message) => (
              <li key={message}>{message}</li>
            ))}
          </ul>
          <div className="boot-progress" aria-hidden="true">
            <span />
          </div>
          <Button className="boot-skip">
            <span className="boot-skip-label">Boot überspringen</span>
            <span className="boot-continue-label">Zur Anmeldung</span>
          </Button>
        </div>
      </section>
    </main>
  );
}
