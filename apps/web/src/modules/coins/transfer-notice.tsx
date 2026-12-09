import { Coins } from "lucide-react";
import { useEffect } from "react";
import { Button } from "../../ui";
import type { Notices } from "./api";

function coinWord(amount: number) {
  return amount === 1 ? "Coin" : "Coins";
}

export function describeNotices(notices: Notices): string {
  const [only] = notices.items;
  if (notices.items.length === 1 && only) {
    const message = only.message ? `: ${only.message}` : "";
    return `${only.senderName} hat dir ${only.amount} ${coinWord(only.amount)} geschickt${message}`;
  }
  return `${notices.items.length} neue Überweisungen, zusammen ${notices.total} ${coinWord(notices.total)}`;
}

export function TransferNotice({
  notices,
  pending,
  onAcknowledge,
  onClose,
}: {
  notices: Notices;
  pending: boolean;
  onAcknowledge: () => void;
  onClose: () => void;
}) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (notices.items.length === 0) return null;
  return (
    <div className="coin-notice" data-theme="dark" role="status">
      <Coins
        className="coin-notice-icon"
        strokeWidth={2.5}
        aria-hidden="true"
      />
      <p className="coin-notice-text">{describeNotices(notices)}</p>
      <Button variant="primary" disabled={pending} onClick={onAcknowledge}>
        Gelesen
      </Button>
    </div>
  );
}
