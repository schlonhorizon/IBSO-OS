import { useId, useState } from "react";
import type { FeedActionProps } from "../../core/feed-action";
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  Field,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "../../ui";

export function CoinFeedAction({
  profiles,
  currentProfileId,
  preferredSlug,
  disabled,
  onDraft,
}: FeedActionProps) {
  const recipients = profiles.filter(
    (profile) => profile.id !== currentProfileId,
  );
  const [open, setOpen] = useState(false);
  const [slug, setSlug] = useState("");
  const [amount, setAmount] = useState("");
  const selectId = useId();
  const amountId = useId();
  const valid =
    /^\d+$/.test(amount) &&
    Number.isSafeInteger(Number(amount)) &&
    Number(amount) >= 1 &&
    recipients.some((person) => person.slug === slug);

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (next) {
          setSlug(
            recipients.find((person) => person.slug === preferredSlug)?.slug ??
              "",
          );
          setAmount("");
        }
        setOpen(next);
      }}
    >
      <DialogTrigger asChild>
        <Button
          variant="ghost"
          size="sm"
          disabled={disabled || !recipients.length}
        >
          Coins schicken
        </Button>
      </DialogTrigger>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Coins schicken</DialogTitle>
          <DialogDescription>
            Die Überweisung wird beim Veröffentlichen des Beitrags gebucht.
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <Field label="Empfänger" htmlFor={selectId}>
            <Select value={slug} onValueChange={setSlug}>
              <SelectTrigger id={selectId}>
                <SelectValue placeholder="Profil wählen" />
              </SelectTrigger>
              <SelectContent>
                {recipients.map((person) => (
                  <SelectItem key={person.id} value={person.slug}>
                    {person.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field label="Betrag in Coins" htmlFor={amountId}>
            <Input
              id={amountId}
              type="number"
              min="1"
              step="1"
              inputMode="numeric"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
            />
          </Field>
        </div>
        <DialogFooter>
          <Button
            variant="primary"
            disabled={!valid}
            onClick={() => {
              onDraft(`@${slug} +${Number(amount)} Coins`);
              setOpen(false);
            }}
          >
            In Beitrag einsetzen
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
