import type {
  ContributedInfoTafel,
  TafelFormat,
  TafelTone,
} from "@ibso/shared";
import type { ReactNode } from "react";
import { cn } from "../../../ui";

export interface InfoTafelContent {
  format: TafelFormat;
  tone: TafelTone;
  kicker?: string;
  title: string;
  text?: string;
  value?: string;
  avatar?: string;
  href?: string;
}

export function infoContentFromContribution(
  info: ContributedInfoTafel,
): InfoTafelContent {
  return {
    format: info.format,
    tone: info.tone,
    kicker: info.kicker,
    title: info.title,
    text: info.text,
    value: info.value,
    avatar: info.avatar,
    href: info.href,
  };
}

/**
 * Darstellung einer Daten-Tafel „info“ (Karte und Vorschau teilen sie).
 * Format s: einzeilige Laufschrift; `staticTicker` (Bewegung reduzieren) zeigt
 * den Text statisch und mit Auslassungspunkten abgeschnitten.
 */
export function renderInfoTafelContent(
  info: InfoTafelContent,
  options: { staticTicker?: boolean } = {},
): { className: string; body: ReactNode } {
  const { format } = info;
  const layoutClass =
    format === "l" ? "tafel--col tafel--center" : "tafel--stack";
  const className = cn(
    "tafel",
    `tafel--${info.tone}`,
    "tafel--info",
    `tafel--info-${format}`,
    layoutClass,
  );
  const more = info.href ? (
    <span className="tafel__kicker">Details ansehen →</span>
  ) : null;
  const avatar = info.avatar ? (
    <img
      className="tafel__avatar tafel-info__avatar"
      src={info.avatar}
      alt=""
    />
  ) : null;

  if (format === "s") {
    const line = info.text ? `${info.title} · ${info.text}` : info.title;
    return {
      className,
      body: (
        <>
          {info.kicker && (
            <span className="tafel__head">
              <span className="tafel__kicker">{info.kicker}</span>
              {info.value && (
                <span className="tafel-info__value tafel-info__value--s">
                  {info.value}
                </span>
              )}
            </span>
          )}
          <span className="tafel-info__row">
            {avatar}
            {!info.kicker && info.value && (
              <span className="tafel-info__value tafel-info__value--s">
                {info.value}
              </span>
            )}
            <span
              className={cn(
                "tafel-info__ticker",
                options.staticTicker && "tafel-info__ticker--static",
              )}
              title={line}
            >
              <span className="tafel-info__ticker-text">{line}</span>
            </span>
          </span>
        </>
      ),
    };
  }

  if (format === "m") {
    return {
      className,
      body: (
        <>
          {info.kicker && <span className="tafel__kicker">{info.kicker}</span>}
          <span className="tafel__who">
            {avatar}
            {info.value && (
              <span className="tafel-info__value tafel-info__value--m">
                {info.value}
              </span>
            )}
          </span>
          <span className="tafel-info__title tafel-info__title--m">
            {info.title}
          </span>
          {info.text && (
            <span className="tafel-info__text tafel-info__text--m">
              {info.text}
            </span>
          )}
          {more}
        </>
      ),
    };
  }

  return {
    className,
    body: (
      <>
        {info.kicker && <span className="tafel__kicker">{info.kicker}</span>}
        {avatar}
        {info.value && (
          <span className="tafel-info__value tafel-info__value--l">
            {info.value}
          </span>
        )}
        <span className="tafel-info__title tafel-info__title--l">
          {info.title}
        </span>
        {info.text && (
          <span className="tafel-info__text tafel-info__text--l">
            {info.text}
          </span>
        )}
        {more}
      </>
    ),
  };
}
