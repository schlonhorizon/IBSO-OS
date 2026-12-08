import type { FeedProfile } from "@ibso/shared";
import { type ComponentType, createContext, useContext } from "react";

export interface FeedActionProps {
  profiles: readonly FeedProfile[];
  currentProfileId: number;
  preferredSlug?: string;
  disabled?: boolean;
  onDraft: (body: string) => void;
}

export const FeedActionContext =
  createContext<ComponentType<FeedActionProps> | null>(null);

export function FeedAction(props: FeedActionProps) {
  const Action = useContext(FeedActionContext);
  return Action ? <Action {...props} /> : null;
}
