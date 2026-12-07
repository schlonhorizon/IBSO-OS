import {
  type FeedMention,
  type FeedNormRef,
  type FeedProfile,
  matchMentionProfile,
  tokenizeFeedText,
} from "@ibso/shared";
import { Fragment } from "react";
import { Link } from "react-router";
import { resolveNormLink } from "../utils";

export interface PostRichTextProps {
  text: string;
  mentions: readonly FeedMention[];
  profiles: readonly FeedProfile[];
  norms: readonly FeedNormRef[];
}

export function PostRichText({
  text,
  mentions,
  profiles,
  norms,
}: PostRichTextProps) {
  const tokens = tokenizeFeedText(text);

  return (
    <p className="wrap-anywhere whitespace-pre-wrap text-base leading-relaxed text-fg">
      {tokens.map((token, index) => {
        const key = `${token.type}-${index}`;
        if (token.type === "text") {
          return <Fragment key={key}>{token.raw}</Fragment>;
        }

        if (token.type === "mention") {
          const matched =
            matchMentionProfile(token.handle, mentions) ??
            matchMentionProfile(token.handle, profiles);

          if (!matched) {
            return <Fragment key={key}>{token.raw}</Fragment>;
          }

          return (
            <Link
              key={key}
              to={`/profil/${encodeURIComponent(matched.slug)}`}
              title={`Profil von ${matched.name} öffnen`}
              className="font-semibold text-link hover:underline"
            >
              {token.raw}
            </Link>
          );
        }

        const normLink = resolveNormLink(token.number, token.part, norms);
        return (
          <Link
            key={key}
            to={normLink.to}
            title={normLink.title}
            className="font-mono font-bold text-accent hover:underline"
          >
            {token.raw}
          </Link>
        );
      })}
    </p>
  );
}
