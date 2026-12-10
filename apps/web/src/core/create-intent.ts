import { useEffect, useRef } from "react";
import { useSearchParams } from "react-router";

/** Adressparameter, mit dem das Menü „+ Neu“ eine Seite zum Anlegen auffordert. */
export const CREATE_PARAM = "neu";

/**
 * Wertet `?neu=1` aus: ruft `onCreate` einmal auf und entfernt den Parameter
 * danach aus der Adresse (ohne neuen Verlaufseintrag). `onCreate` bekommt die
 * übrigen Parameter und darf weitere entfernen, etwa einen geöffneten Plan.
 */
export function useCreateIntent(
  onCreate: (nextParams: URLSearchParams) => void,
) {
  const [params, setParams] = useSearchParams();
  const handler = useRef(onCreate);
  handler.current = onCreate;
  const requested = params.get(CREATE_PARAM) === "1";

  useEffect(() => {
    if (!requested) {
      return;
    }
    const next = new URLSearchParams(params);
    next.delete(CREATE_PARAM);
    handler.current(next);
    setParams(next, { replace: true });
  }, [requested, params, setParams]);
}
