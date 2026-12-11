import "./tafeln.css";
import { Presentation } from "lucide-react";
import { createElement, Fragment } from "react";
import type { WebModule } from "../../modules";
import { TafelEinblendung } from "./components/tafel-einblendung";
import { TafelLaufband } from "./components/tafel-laufband";
import { TafelMasten } from "./components/tafel-masten";
import { TafelPruefstand } from "./components/tafel-pruefstand";
import { TafelToggle } from "./components/tafel-toggle";
import { TafelnProvider } from "./state";

function TafelShellOverlay() {
  return createElement(
    Fragment,
    null,
    createElement(TafelMasten),
    createElement(TafelEinblendung),
  );
}

export const manifest: WebModule = {
  id: "tafeln",
  title: "Tafeln",
  icon: Presentation,
  routes: [{ path: "/tafeln/pruefstand", Component: TafelPruefstand }],
  shell: {
    Provider: TafelnProvider,
    headerControl: TafelToggle,
    belowHeader: TafelLaufband,
    overlay: TafelShellOverlay,
  },
};
