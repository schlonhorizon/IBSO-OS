import type {
  ContributedInfoTafel,
  TafelDesign,
  TafelFormat,
} from "@ibso/shared";
import type { ReactNode } from "react";
import type { TafelPreviewProps } from "../../../core/tafel-slot";
import { cn } from "../../../ui";
import { CustomTafelSymbol } from "../icons";
import {
  infoContentFromContribution,
  renderInfoTafelContent,
} from "./tafel-info";
import { useFitWords } from "./use-fit-words";

export function renderCustomTafelContent({
  format,
  text,
  buyerName,
  design,
}: {
  format: TafelFormat;
  text: string;
  buyerName: string;
  design: TafelDesign;
}): {
  className: string;
  body: ReactNode;
} {
  const hasIcon = design.icon !== "none";
  const layoutClass =
    format === "s"
      ? "tafel--stack"
      : format === "m"
        ? "tafel--stack"
        : "tafel--col tafel--center";
  const textClass =
    format === "s"
      ? "tafel__txt tafel__custom-text tafel__custom-text--s"
      : format === "m"
        ? "tafel__txt tafel__custom-text tafel__custom-text--m"
        : "tafel__txt tafel__custom-text tafel__custom-text--l";
  const iconClass =
    format === "s"
      ? "tafel__custom-icon tafel__custom-icon--s"
      : format === "m"
        ? "tafel__custom-icon tafel__custom-icon--m"
        : "tafel__custom-icon tafel__custom-icon--l";

  return {
    className: cn(
      "tafel tafel--custom",
      `tafel--custom-${design.color}`,
      `tafel-pattern--${design.pattern}`,
      `tafel--custom-format-${format}`,
      layoutClass,
    ),
    body:
      format === "s" ? (
        <>
          <span className="tafel__custom-row">
            {hasIcon && (
              <span className={iconClass}>
                <CustomTafelSymbol icon={design.icon} />
              </span>
            )}
            <span className={textClass}>{text}</span>
          </span>
          <span className="tafel__custom-meta">
            <span className="tafel__kicker">Von {buyerName}</span>
            <span className="tafel__kicker">24 h</span>
          </span>
        </>
      ) : format === "m" ? (
        <>
          <span className="tafel__head">
            <span className="tafel__kicker">Von {buyerName}</span>
            {hasIcon && (
              <span className={iconClass}>
                <CustomTafelSymbol icon={design.icon} />
              </span>
            )}
          </span>
          <p className={textClass}>{text}</p>
          <span className="tafel__custom-meta">
            <span className="tafel__kicker">Eigene Tafel · 24 h</span>
          </span>
        </>
      ) : (
        <>
          {hasIcon && (
            <span className={iconClass}>
              <CustomTafelSymbol icon={design.icon} />
            </span>
          )}
          <p className={textClass}>{text}</p>
          <span className="tafel__custom-meta tafel__custom-meta--center">
            <span className="tafel__kicker">Von {buyerName} · 24 h</span>
          </span>
        </>
      ),
  };
}

function TafelInfoPreview({ info }: { info: ContributedInfoTafel }) {
  const { className, body } = renderInfoTafelContent(
    infoContentFromContribution(info),
  );
  const fitRef = useFitWords<HTMLDivElement>();
  return (
    <div
      className="tafel-world tafel-preview-shell"
      data-tafel-preview=""
      data-tafel-kind="info"
      data-tafel-format={info.format}
      data-tafel-tone={info.tone}
    >
      <div
        className={cn(
          "tafel-preview-stage",
          `tafel-preview-stage--${info.format}`,
        )}
      >
        <div
          ref={fitRef}
          className={cn(className, "tafel--static")}
          data-tafel-kind="info"
          data-tafel-format={info.format}
          data-tafel-tone={info.tone}
        >
          {body}
          <span className="tafel__glare tafel__glare--0" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

function TafelOwnPreview({
  format,
  text,
  buyerName,
  design,
}: {
  format: TafelFormat;
  text: string;
  buyerName: string;
  design: TafelDesign;
}) {
  const fitRef = useFitWords<HTMLDivElement>();
  const displayText = text.trim() || "Dein Text erscheint hier …";
  const displayBuyer = buyerName.trim() || "IBSO-Profil";
  const { className, body } = renderCustomTafelContent({
    format,
    text: displayText,
    buyerName: displayBuyer,
    design,
  });

  return (
    <div
      className="tafel-world tafel-preview-shell"
      data-tafel-preview=""
      data-tafel-format={format}
      data-tafel-color={design.color}
      data-tafel-pattern={design.pattern}
      data-tafel-icon={design.icon}
    >
      <div
        className={cn("tafel-preview-stage", `tafel-preview-stage--${format}`)}
      >
        <div
          ref={fitRef}
          className={cn(className, "tafel--static")}
          data-tafel-kind="custom"
          data-tafel-format={format}
          data-tafel-color={design.color}
          data-tafel-pattern={design.pattern}
          data-tafel-icon={design.icon}
        >
          {body}
          <span className="tafel__glare tafel__glare--0" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}

export function TafelCustomPreview(props: TafelPreviewProps) {
  if (props.kind === "info") {
    return <TafelInfoPreview info={props.info} />;
  }
  return <TafelOwnPreview {...props} />;
}
