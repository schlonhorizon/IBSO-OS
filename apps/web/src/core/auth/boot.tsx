import { type QueryClient, useQueryClient } from "@tanstack/react-query";
import { useEffect, useEffectEvent, useState } from "react";
import { Button } from "../../ui";
import { fetchLoginProfiles } from "../api";
import { MAINFRAME_NODE } from "../mainframe";
import { loginProfilesQueryKey } from "./screens";

const systemMessages = [
  `VERBINDE MIT MAINFRAME ${MAINFRAME_NODE} …`,
  "NORMENREGISTER GELADEN",
  "RUDOLF · KÜHLUNG AKTIV",
];

/* Was der Boot zeigt, liegt vor dem ersten Bild bereit: so muss der Browser
   während der Animation weder Schriften tauschen noch Bilder dekodieren. */
const bootFonts = ['900 1em "Archivo"', '700 1em "Plex Mono"'];
const bootImages = ["/truss.svg"];
/* Länger wartet der Boot nicht auf langsame Dateien. */
const bootPreloadLimitMs = 1200;

function loadImage(src: string) {
  const image = new Image();
  image.decoding = "async";
  image.src = src;
  return image.decode().catch(() => undefined);
}

async function preloadBootAssets(queryClient: QueryClient) {
  const fonts =
    "fonts" in document
      ? bootFonts.map((font) => document.fonts.load(font).catch(() => []))
      : [];
  const photos = queryClient
    .fetchQuery({
      queryKey: loginProfilesQueryKey,
      queryFn: ({ signal }) => fetchLoginProfiles(signal),
    })
    .then((profiles) =>
      Promise.all(
        profiles.flatMap((profile) =>
          profile.photo ? [loadImage(profile.photo)] : [],
        ),
      ),
    )
    .catch(() => undefined);
  await Promise.all([...fonts, ...bootImages.map(loadImage), photos]);
}

export function Boot({ onFinish }: { onFinish: () => void }) {
  const finish = useEffectEvent(onFinish);
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    let active = true;
    const markReady = () => {
      if (active) setReady(true);
    };
    const limit = setTimeout(markReady, bootPreloadLimitMs);
    void preloadBootAssets(queryClient).finally(markReady);
    return () => {
      active = false;
      clearTimeout(limit);
    };
  }, [queryClient]);

  useEffect(() => {
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    let timer: ReturnType<typeof setTimeout> | undefined;
    function scheduleFinish() {
      clearTimeout(timer);
      if (ready && !motion.matches) {
        const time = getComputedStyle(
          document.documentElement,
        ).getPropertyValue("--boot-duration-ms");
        timer = setTimeout(finish, Number.parseFloat(time) || 3600);
      }
    }
    scheduleFinish();
    motion.addEventListener("change", scheduleFinish);
    return () => {
      clearTimeout(timer);
      motion.removeEventListener("change", scheduleFinish);
    };
  }, [ready]);

  useEffect(() => {
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Enter" || event.key === " ") {
        event.preventDefault();
      }
      finish();
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: The boot screen already listens for keydown on window.
    <main
      data-theme="dark"
      data-boot={ready ? "ready" : "loading"}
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
            <span aria-hidden="true" className="boot-logo">
              <span className="boot-glow">IBSO</span>
              <span className="boot-frame">
                <span>IBSO</span>
              </span>
              <span className="boot-wordmark">IBSO</span>
              <span className="boot-solid">IBSO</span>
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
