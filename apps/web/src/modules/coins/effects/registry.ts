import { loginEffectProducts } from "@ibso/shared";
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
    ...loginEffectProducts.confetti,
    id: "confetti",
    kicker: "IBSO-OS · KONFETTIFREIGABE ERTEILT",
    heading: "Willkommen im Dienst!",
    ariaLabel: "Konfettifreigabe",
    Component: ConfettiEffect,
  },
  "christmas-confetti": {
    ...loginEffectProducts["christmas-confetti"],
    id: "christmas-confetti",
    kicker: "IBSO-OS · WINTERFREIGABE ERTEILT",
    heading: "Frohen Dienstantritt!",
    ariaLabel: "Weihnachtskonfetti",
    Component: ChristmasConfettiEffect,
  },
  snowfall: {
    ...loginEffectProducts.snowfall,
    id: "snowfall",
    kicker: "IBSO-OS · WINTERDIENST AKTIV",
    heading: "Schneefall gemeldet!",
    ariaLabel: "Schneefall",
    Component: SnowfallEffect,
  },
  fireworks: {
    ...loginEffectProducts.fireworks,
    id: "fireworks",
    kicker: "IBSO-OS · SONDERFREIGABE PYRO",
    heading: "Schicht erfolgreich gezündet!",
    ariaLabel: "Feuerwerk",
    Component: FireworksEffect,
  },
  "fairy-lights": {
    ...loginEffectProducts["fairy-lights"],
    id: "fairy-lights",
    kicker: "IBSO-OS · FESTBELEUCHTUNG",
    heading: "Beleuchtung zugeschaltet!",
    ariaLabel: "Lichterkette",
    Component: FairyLightsEffect,
  },
  "rudolf-melts": {
    ...loginEffectProducts["rudolf-melts"],
    id: "rudolf-melts",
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
