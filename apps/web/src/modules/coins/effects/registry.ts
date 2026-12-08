import { ChristmasConfettiEffect } from "./christmas-confetti";
import { ConfettiEffect } from "./confetti";
import { FairyLightsEffect } from "./fairy-lights";
import { FireworksEffect } from "./fireworks";
import { RudolfMeltsEffect } from "./rudolf-melts";
import { SnowfallEffect } from "./snowfall";
import type { LoginEffectDefinition, LoginEffectId } from "./types";

export const DEFAULT_LOGIN_EFFECT_ID: LoginEffectId = "confetti";

export const effectRegistry: Readonly<
  Record<LoginEffectId, LoginEffectDefinition>
> = {
  confetti: {
    id: "confetti",
    name: "Konfetti",
    description:
      "Dein einmaliger Konfetti-Effekt aus dem IBSO-Shop wurde erfolgreich gezündet.",
    kicker: "IBSO-OS · KONFETTIFREIGABE ERTEILT",
    heading: "Willkommen im Dienst!",
    ariaLabel: "Konfettifreigabe",
    Component: ConfettiEffect,
  },
  "christmas-confetti": {
    id: "christmas-confetti",
    name: "Weihnachtskonfetti",
    description:
      "Saisonale Freigabe mit Sternen und Geschenkboxen gemäß Winterdienstanweisung.",
    kicker: "IBSO-OS · WINTERFREIGABE ERTEILT",
    heading: "Frohen Dienstantritt!",
    ariaLabel: "Weihnachtskonfetti",
    Component: ChristmasConfettiEffect,
  },
  snowfall: {
    id: "snowfall",
    name: "Schneefall",
    description:
      "Kontrollierter Niederschlag im Anmeldebereich, räumt sich selbstständig nach fünf Sekunden.",
    kicker: "IBSO-OS · WINTERDIENST AKTIV",
    heading: "Schneefall gemeldet!",
    ariaLabel: "Schneefall",
    Component: SnowfallEffect,
  },
  fireworks: {
    id: "fireworks",
    name: "Feuerwerk",
    description:
      "Genehmigte Höhenpyrotechnik für besondere Schichtbeginne ohne Rußentwicklung.",
    kicker: "IBSO-OS · SONDERFREIGABE PYRO",
    heading: "Schicht erfolgreich gezündet!",
    ariaLabel: "Feuerwerk",
    Component: FireworksEffect,
  },
  "fairy-lights": {
    id: "fairy-lights",
    name: "Lichterkette",
    description:
      "Festliche Oberleitung fährt von oben ins Sichtfeld ein und prüft alle Fassungen.",
    kicker: "IBSO-OS · FESTBELEUCHTUNG",
    heading: "Beleuchtung zugeschaltet!",
    ariaLabel: "Lichterkette",
    Component: FairyLightsEffect,
  },
  "rudolf-melts": {
    id: "rudolf-melts",
    name: "Rudolf schmilzt",
    description:
      "Das Gemeinschaftskonto verliert kurzzeitig an Standfestigkeit und zieht sich in eine Pfütze zurück.",
    kicker: "IBSO-OS · TAUWETTERWARNUNG",
    heading: "Rudolf taut ab!",
    ariaLabel: "Rudolf schmilzt",
    Component: RudolfMeltsEffect,
  },
};

export const effectList: readonly LoginEffectDefinition[] =
  Object.values(effectRegistry);

export function getLoginEffect(
  id: string | null | undefined,
): LoginEffectDefinition {
  if (id && Object.hasOwn(effectRegistry, id)) {
    return effectRegistry[id as LoginEffectId];
  }
  return effectRegistry[DEFAULT_LOGIN_EFFECT_ID];
}
