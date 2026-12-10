import {
  cleanTafelText,
  coinRules,
  type FeedNotice,
  type LoginEffectId,
  loginEffectProducts,
  matchMentionProfile,
  type NameColor,
  type NameStyle,
  nameColors,
  nameStyles,
  normalizeTafelDesign,
  normalizeTafelFormat,
  type PersonalField,
  type PersonalValues,
  type ProfileFrame,
  type PurchaseInput,
  personalTextMaxLength,
  profileFrames,
  skinProducts,
  type TafelDesign,
  tafelTextMaxLength,
  titleForEarned,
} from "@ibso/shared";
import { and, asc, desc, eq, gt, gte, sql } from "drizzle-orm";
import { listUnlockedSkins, unlockSkin } from "../../core/skins.ts";
import type { AppDatabase } from "../../db/client.ts";
import {
  events,
  profiles,
  type StoredEvent,
  sessions,
} from "../../db/schema.ts";
import {
  accountState,
  inventory,
  ledger,
  loginEffectClaims,
  shopItems,
  visibility,
} from "./schema.ts";

type LedgerReader = Pick<AppDatabase, "select">;
type LedgerWriter = Pick<AppDatabase, "insert">;

export type ActiveCosmetic =
  | { slug: string; kind: "frame"; value: ProfileFrame }
  | { slug: string; kind: "name-color"; value: NameColor }
  | { slug: string; kind: "name-style"; value: NameStyle };

export class CoinError extends Error {
  readonly status: 400 | 403 | 404 | 409;
  readonly code: string;

  constructor(status: 400 | 403 | 404 | 409, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

function lookupProfile(db: LedgerReader, slug: string) {
  const profile = db
    .select({
      id: profiles.id,
      slug: profiles.slug,
      name: profiles.name,
    })
    .from(profiles)
    .where(eq(profiles.slug, slug))
    .get();
  if (!profile) {
    throw new CoinError(404, "profile_not_found", "Profil nicht gefunden.");
  }
  return profile;
}

function totals() {
  return {
    balance: sql<number>`${coinRules.startingBalance} + coalesce(sum(${ledger.amount}), 0)`,
    earned: sql<number>`coalesce(sum(case when ${ledger.kind} in ('norm', 'werk', 'reply', 'reaction', 'tafel') then ${ledger.amount} else 0 end), 0)`,
  };
}

function readTotals(db: LedgerReader, profileId: number) {
  const row = db
    .select(totals())
    .from(ledger)
    .where(eq(ledger.profileId, profileId))
    .get();
  return row ?? { balance: coinRules.startingBalance, earned: 0 };
}

function checkFunds(db: LedgerReader, profileId: number, cost: number) {
  if (readTotals(db, profileId).balance < cost) {
    throw new CoinError(
      409,
      "insufficient_coins",
      "Das Coin-Guthaben reicht dafür nicht aus.",
    );
  }
}

function book(db: LedgerWriter, entry: typeof ledger.$inferInsert) {
  return db.insert(ledger).values(entry).returning({ id: ledger.id }).get().id;
}

export function rewardForEvent(event: StoredEvent, db: AppDatabase) {
  const { type, actorId, subjectId, data } = event;
  if (actorId === null || subjectId === null) return;

  if (type === "norm.created") {
    const reference =
      typeof data.ibsoId === "string" ? ` · ${data.ibsoId}` : "";
    reward(actorId, "norm", `Norm angelegt${reference}`, `norm:${event.id}`);
    return;
  }

  if (type === "werk.commissioned") {
    // Gutschrift geht an den Verantwortlichen; ohne ihn gibt es keine Buchung.
    const responsibleId = data.responsibleId;
    if (typeof responsibleId !== "number") return;
    const name = typeof data.name === "string" ? ` · ${data.name}` : "";
    reward(
      responsibleId,
      "werk",
      `Werk in Betrieb genommen${name}`,
      `werk:${subjectId}`,
    );
    return;
  }

  const isReply =
    type === "feed.post_created" && typeof data.parentId === "number";
  const isReaction = type === "feed.reacted" && data.active === true;
  if (!isReply && !isReaction) return;

  const targetId = isReply ? Number(data.parentId) : subjectId;
  const originalPost = db
    .select({ id: events.id, author: events.actorId })
    .from(events)
    .where(
      and(
        eq(events.type, "feed.post_created"),
        eq(events.subjectType, "post"),
        eq(events.subjectId, targetId),
      ),
    )
    .orderBy(desc(events.id))
    .get();
  const author = originalPost?.author;
  if (!originalPost || author == null || author === actorId) return;

  if (isReply) {
    reward(author, "reply", "Antwort im Feed erhalten", `reply:${event.id}`);
  } else {
    reward(
      author,
      "reaction",
      "Reaktion im Feed erhalten",
      `reaction:${originalPost.id}:${actorId}`,
    );
  }

  function reward(
    profileId: number,
    kind: "norm" | "werk" | "reply" | "reaction",
    memo: string,
    rewardKey: string,
  ) {
    if (actorId === null) return;
    db.insert(ledger)
      .values({
        profileId,
        actorId,
        kind,
        memo,
        rewardKey,
        amount: coinRules.reward[kind],
        createdAt: event.createdAt,
      })
      .onConflictDoNothing({ target: ledger.rewardKey })
      .run();
  }
}

export function reportVisibility(
  db: AppDatabase,
  profileId: number,
  visible: boolean,
  nowMs = Date.now(),
) {
  return db.transaction(
    (tx) => {
      if (!visible) {
        tx.delete(visibility).where(eq(visibility.profileId, profileId)).run();
        return { awarded: false, elapsed: 0, dailyLimitReached: false };
      }

      const previous = tx
        .select()
        .from(visibility)
        .where(eq(visibility.profileId, profileId))
        .get();
      const sinceLast = previous ? nowMs - previous.lastPulse : 0;
      let elapsed =
        previous && sinceLast >= 0 && sinceLast <= coinRules.visibilityMaxGapMs
          ? previous.elapsed + Math.min(sinceLast, coinRules.visibilityPulseMs)
          : 0;
      let awarded = false;

      const now = new Date(nowMs).toISOString();
      const startOfDay = `${now.slice(0, 10)}T00:00:00.000Z`;
      const row = tx
        .select({ count: sql<number>`count(*)` })
        .from(ledger)
        .where(
          and(
            eq(ledger.profileId, profileId),
            eq(ledger.kind, "tafel"),
            gte(ledger.createdAt, startOfDay),
          ),
        )
        .get();
      const count = row?.count ?? 0;
      if (elapsed >= coinRules.tafelRewardMs) {
        awarded = count < coinRules.tafelDailyLimit;
        if (awarded) {
          book(tx, {
            profileId,
            actorId: profileId,
            amount: coinRules.reward.tafel,
            kind: "tafel",
            memo: "Tafel-Dienstzeit",
            createdAt: now,
          });
        }
        elapsed -= coinRules.tafelRewardMs;
      }

      tx.insert(visibility)
        .values({ profileId, lastPulse: nowMs, elapsed })
        .onConflictDoUpdate({
          target: visibility.profileId,
          set: { lastPulse: nowMs, elapsed },
        })
        .run();
      return {
        awarded,
        elapsed,
        dailyLimitReached: count + Number(awarded) >= coinRules.tafelDailyLimit,
      };
    },
    { behavior: "immediate" },
  );
}

export function transferCoins(
  db: AppDatabase,
  sender: { id: number; name: string },
  slug: string,
  amount: number,
  reference = "",
) {
  return db.transaction(
    (tx) => {
      const recipient = lookupProfile(tx, slug);
      if (recipient.id === sender.id) {
        throw new CoinError(
          400,
          "same_profile",
          "Bitte wähle ein anderes Profil.",
        );
      }
      checkFunds(tx, sender.id, amount);
      const kind = "transfer";
      book(tx, {
        profileId: sender.id,
        actorId: sender.id,
        amount: -amount,
        kind,
        memo: `Überweisung an ${recipient.name}${reference}`,
      });
      book(tx, {
        profileId: recipient.id,
        actorId: sender.id,
        amount,
        kind,
        memo: `Überweisung von ${sender.name}${reference}`,
      });
      return { ok: true as const };
    },
    { behavior: "immediate" },
  );
}

const transferExample = "@Name +5 Coins Danke";
const messageMarker = " · Nachricht: ";
const messageMaxLength = 140;

function cleanTransferMessage(raw: string | undefined) {
  // biome-ignore lint/suspicious/noControlCharactersInRegex: Entfernt Steuerzeichen aus freien Nutzereingaben
  const cleaned = (raw ?? "").replace(/[\u0000-\u001F\u007F\s]+/g, " ").trim();
  return cleaned.slice(0, messageMaxLength).trim();
}

export function processPostTransfer(event: StoredEvent, db: AppDatabase) {
  const { body } = event.data;
  if (
    typeof body !== "string" ||
    event.actorId === null ||
    event.subjectId === null
  )
    return;
  const text = body.trim();
  // Nur Beiträge, die mit "@Name +" beginnen, gelten als Überweisungsversuch.
  if (!/^@[^@+\n]+?\s+\+/u.test(text)) return;
  const command = /^@([^@+\n]+?)\s+\+(\S+)\s+Coins?(?=\s|$)([\s\S]*)$/iu.exec(
    text,
  );
  const senderId = event.actorId;
  db.transaction(
    (tx) => {
      const stored = tx
        .select({ data: events.data })
        .from(events)
        .where(eq(events.id, event.id))
        .get();
      if (!stored || stored.data.notice) return;
      let notice: FeedNotice;
      try {
        if (!command)
          throw new CoinError(
            400,
            "invalid_transfer",
            `Überweisung nicht erkannt. Schreibe zum Beispiel: ${transferExample}`,
          );
        const [, handle, rawAmount, rawMessage] = command;
        if (!handle || !rawAmount)
          throw new Error("Überweisung unvollständig.");
        const message = cleanTransferMessage(rawMessage);
        const amount = Number(rawAmount);
        if (
          !/^\d+$/.test(rawAmount) ||
          !Number.isSafeInteger(amount) ||
          amount < 1
        )
          throw new CoinError(
            400,
            "invalid_amount",
            "Bitte gib einen ganzen Betrag von mindestens 1 Coin an.",
          );
        const people = tx
          .select({ id: profiles.id, name: profiles.name, slug: profiles.slug })
          .from(profiles)
          .all();
        const recipient = matchMentionProfile(handle, people);
        if (!recipient)
          throw new CoinError(
            404,
            "profile_not_found",
            `Empfänger @${handle} ist unbekannt. Beispiel: ${transferExample}`,
          );
        const sender = people.find((person) => person.id === senderId);
        if (!sender) throw new Error("Absenderprofil fehlt.");
        transferCoins(
          db,
          sender,
          recipient.slug,
          amount,
          ` · Feed-Beitrag #${event.subjectId}${message ? `${messageMarker}${message}` : ""}`,
        );
        notice = {
          kind: "success",
          message: `${amount} ${amount === 1 ? "Coin" : "Coins"} an ${recipient.name} überwiesen${message ? `: „${message}“` : "."}`,
        };
      } catch (error) {
        if (!(error instanceof CoinError)) throw error;
        notice = { kind: "error", message: error.message };
      }
      tx.update(events)
        .set({ data: { ...stored.data, notice } })
        .where(eq(events.id, event.id))
        .run();
    },
    { behavior: "immediate" },
  );
}

export interface TransferNotice {
  id: number;
  senderName: string;
  amount: number;
  message: string | null;
}

function ownTransferWhere(profileId: number) {
  return and(
    eq(ledger.profileId, profileId),
    eq(ledger.kind, "transfer"),
    gt(ledger.amount, 0),
  );
}

export function readTransferNotices(db: AppDatabase, profileId: number) {
  const state = db
    .select({ last: accountState.lastNoticeLedgerId })
    .from(accountState)
    .where(eq(accountState.profileId, profileId))
    .get();
  const rows = db
    .select({
      id: ledger.id,
      amount: ledger.amount,
      memo: ledger.memo,
      senderName: profiles.name,
    })
    .from(ledger)
    .innerJoin(profiles, eq(profiles.id, ledger.actorId))
    .where(and(ownTransferWhere(profileId), gt(ledger.id, state?.last ?? 0)))
    .orderBy(asc(ledger.id))
    .all();
  const items: TransferNotice[] = rows.map((row) => {
    const at = row.memo.indexOf(messageMarker);
    const message =
      at >= 0 ? row.memo.slice(at + messageMarker.length).trim() : "";
    return {
      id: row.id,
      senderName: row.senderName,
      amount: row.amount,
      message: message || null,
    };
  });
  return {
    items,
    total: items.reduce((sum, item) => sum + item.amount, 0),
  };
}

export function acknowledgeTransferNotices(
  db: AppDatabase,
  profileId: number,
  upTo: number,
) {
  return db.transaction(
    (tx) => {
      // Nur eigene Überweisungseinträge zählen: fremde IDs wirken nicht.
      const own = tx
        .select({ id: sql<number>`coalesce(max(${ledger.id}), 0)` })
        .from(ledger)
        .where(and(ownTransferWhere(profileId), sql`${ledger.id} <= ${upTo}`))
        .get();
      const confirmed = own?.id ?? 0;
      tx.insert(accountState)
        .values({ profileId, lastNoticeLedgerId: confirmed })
        .onConflictDoUpdate({
          target: accountState.profileId,
          set: {
            lastNoticeLedgerId: sql`max(${accountState.lastNoticeLedgerId}, ${confirmed})`,
          },
        })
        .run();
      return { ok: true as const };
    },
    { behavior: "immediate" },
  );
}

export function adjustCoins(
  db: AppDatabase,
  admin: { id: number; name: string },
  slug: string,
  amount: number,
  memo: string,
) {
  return db.transaction(
    (tx) => {
      const profile = lookupProfile(tx, slug);
      if (amount < 0) checkFunds(tx, profile.id, -amount);
      book(tx, {
        profileId: profile.id,
        actorId: admin.id,
        amount,
        kind: "adjustment",
        memo: `${admin.name} · ${memo}`,
      });
      return { ok: true as const };
    },
    { behavior: "immediate" },
  );
}

function resolvePersonalization(
  fields: readonly PersonalField[] | null,
  input?: PersonalValues,
): PersonalValues | null {
  if (!fields || fields.length === 0) return null;
  const result: PersonalValues = {};
  for (const field of fields) {
    const raw = input?.[field.key];
    if (field.type === "boolean") {
      if (raw !== undefined && typeof raw !== "boolean") {
        throw new CoinError(
          400,
          "invalid_input",
          `Ungültige Angabe für „${field.label}“.`,
        );
      }
      result[field.key] = raw === undefined ? Boolean(field.defaultValue) : raw;
      continue;
    }
    if (raw !== undefined && typeof raw !== "string") {
      throw new CoinError(
        400,
        "invalid_input",
        `Ungültige Angabe für „${field.label}“.`,
      );
    }
    const limit = Math.min(
      field.maxLength ?? personalTextMaxLength,
      personalTextMaxLength,
    );
    if (raw === undefined) {
      result[field.key] = String(field.defaultValue);
      continue;
    }
    // biome-ignore lint/suspicious/noControlCharactersInRegex: Entfernt Steuerzeichen aus freien Nutzereingaben
    const cleaned = raw.replace(/[\u0000-\u001F\u007F]+/g, " ").trim();
    if (cleaned.length > limit) {
      throw new CoinError(
        400,
        "invalid_input",
        `„${field.label}“ darf höchstens ${limit} Zeichen lang sein.`,
      );
    }
    result[field.key] = cleaned || String(field.defaultValue);
  }
  return result;
}

function loginEffectId(item: typeof shopItems.$inferSelect) {
  if (item.kind === "confetti") return "confetti";
  return item.kind === "login-effect" ? item.id : null;
}

function skinProductId(item: typeof shopItems.$inferSelect) {
  if (item.kind !== "skin") return undefined;
  return skinProducts.find(({ id }) => id === item.value)?.id;
}

function readInventory(db: LedgerReader, profileId: number) {
  return db
    .select({ entry: inventory, item: shopItems })
    .from(inventory)
    .innerJoin(shopItems, eq(inventory.itemId, shopItems.id))
    .where(eq(inventory.profileId, profileId))
    .orderBy(desc(inventory.id))
    .all()
    .map(
      ({
        entry: {
          id,
          active,
          text,
          personalization,
          expiresAt,
          usedAt,
          purchasedAt,
          loginEffectMode,
        },
        item,
      }) => ({
        id,
        active,
        text,
        personalization,
        expiresAt,
        usedAt,
        purchasedAt,
        loginEffectMode:
          item.kind === "confetti"
            ? ("once" as const)
            : item.kind === "login-effect"
              ? (loginEffectMode ?? "once")
              : null,
        item,
      }),
    );
}

function stillOwned(
  entry: ReturnType<typeof readInventory>[number],
  now: string,
) {
  return (
    entry.usedAt === null && (entry.expiresAt === null || entry.expiresAt > now)
  );
}

export function readShop(
  db: AppDatabase,
  profileId: number,
  nowMs = Date.now(),
) {
  const now = new Date(nowMs).toISOString();
  const ownedEntries = new Map<
    string,
    {
      id: number;
      text: string | null;
      personalization: PersonalValues | null;
      expiresAt: string | null;
    }
  >();
  const permanentEffects = new Set<string>();
  const unlockedSkins = new Set(listUnlockedSkins(db, profileId));
  for (const entry of readInventory(db, profileId)) {
    if (!stillOwned(entry, now)) continue;
    const itemId = loginEffectId(entry.item) ?? entry.item.id;
    if (entry.loginEffectMode === "permanent") {
      permanentEffects.add(itemId);
    } else if (!ownedEntries.has(itemId)) {
      ownedEntries.set(itemId, {
        id: entry.id,
        text: entry.text,
        personalization: entry.personalization,
        expiresAt: entry.expiresAt,
      });
    }
  }
  const items = db
    .select()
    .from(shopItems)
    .orderBy(asc(shopItems.price), asc(shopItems.id))
    .all()
    .filter(
      (item) =>
        item.kind !== "confetti" &&
        (item.kind !== "skin" || skinProductId(item) !== undefined) &&
        (item.kind !== "login-effect" ||
          Object.hasOwn(loginEffectProducts, item.id)),
    )
    .map((item) => {
      const owned = ownedEntries.get(item.id);
      const skinId = skinProductId(item);
      return {
        ...item,
        owned: skinId ? unlockedSkins.has(skinId) : Boolean(owned),
        ownsPermanentEffect: permanentEffects.has(item.id),
        ownedEntryId: owned?.id ?? null,
        ownedText: owned?.text ?? null,
        ownedExpiresAt: owned?.expiresAt ?? null,
        ownedPersonalization: owned?.personalization ?? null,
      };
    });
  const sum = readTotals(db, profileId);
  const buyerRow = db
    .select({ name: profiles.name })
    .from(profiles)
    .where(eq(profiles.id, profileId))
    .get();
  return {
    items,
    balance: sum.balance,
    buyer: {
      name: buyerRow?.name ?? "",
      title: titleForEarned(sum.earned),
    },
  };
}

function isProfileFrame(value: string | null): value is ProfileFrame {
  return value !== null && (profileFrames as readonly string[]).includes(value);
}

function isNameColor(value: string | null): value is NameColor {
  return value !== null && (nameColors as readonly string[]).includes(value);
}

function isNameStyle(value: string | null): value is NameStyle {
  return value !== null && (nameStyles as readonly string[]).includes(value);
}

export function readAccount(
  db: AppDatabase,
  slug: string,
  viewer: { id: number; isAdmin: boolean },
  sessionId: string,
) {
  const profile = lookupProfile(db, slug);
  const sum = readTotals(db, profile.id);
  const isOwn = viewer.id === profile.id;
  const canViewStatement = isOwn || viewer.isAdmin;
  const statement = canViewStatement
    ? db
        .select({
          id: ledger.id,
          amount: ledger.amount,
          kind: ledger.kind,
          memo: ledger.memo,
          createdAt: ledger.createdAt,
        })
        .from(ledger)
        .where(eq(ledger.profileId, profile.id))
        .orderBy(desc(ledger.id))
        .all()
    : null;
  const session = isOwn
    ? db
        .select({ start: sessions.createdAt })
        .from(sessions)
        .where(eq(sessions.id, sessionId))
        .get()
    : null;
  const today = new Date().toISOString().slice(0, 10);
  const duty =
    session && statement
      ? statement.reduce(
          (sums, row) => {
            if (row.kind === "tafel") {
              sums.total += row.amount;
              if (row.createdAt >= session.start) sums.session += row.amount;
              if (row.createdAt.startsWith(today)) sums.today += row.amount;
            }
            return sums;
          },
          { session: 0, today: 0, total: 0 },
        )
      : null;
  const items = readInventory(db, profile.id);
  let frame: ProfileFrame | null = null;
  let nameColor: NameColor | null = null;
  let nameStyle: NameStyle | null = null;
  for (const entry of items) {
    if (!entry.active) continue;
    if (entry.item.kind === "frame" && isProfileFrame(entry.item.value)) {
      frame = entry.item.value;
    } else if (
      entry.item.kind === "name-color" &&
      isNameColor(entry.item.value)
    ) {
      nameColor = entry.item.value;
    } else if (
      entry.item.kind === "name-style" &&
      isNameStyle(entry.item.value)
    ) {
      nameStyle = entry.item.value;
    }
  }
  return {
    ...profile,
    ...sum,
    duty,
    title: titleForEarned(sum.earned),
    frame,
    nameColor,
    nameStyle,
    statement,
    inventory: items,
    isOwn,
    canAdjust: viewer.isAdmin,
    loginEffectEnabled: isOwn ? readLoginEffectEnabled(db, profile.id) : null,
  };
}

function isCosmetic(
  kind: string,
): kind is "frame" | "name-color" | "name-style" {
  return kind === "frame" || kind === "name-color" || kind === "name-style";
}

function setEquipped(
  db: Pick<AppDatabase, "update" | "select">,
  profileId: number,
  entryId: number,
  kind: "frame" | "name-color" | "name-style" | "login-effect",
  active: boolean,
) {
  if (active) {
    db.update(inventory)
      .set({ active: false })
      .where(
        and(
          eq(inventory.profileId, profileId),
          sql`${inventory.itemId} in ${db
            .select({ id: shopItems.id })
            .from(shopItems)
            .where(eq(shopItems.kind, kind))}`,
        ),
      )
      .run();
  }
  db.update(inventory).set({ active }).where(eq(inventory.id, entryId)).run();
}

export function equipItem(db: AppDatabase, profileId: number, entryId: number) {
  return db.transaction(
    (tx) => {
      const entry = readInventory(tx, profileId).find(
        ({ id }) => id === entryId,
      );
      if (!entry || !isCosmetic(entry.item.kind)) {
        throw new CoinError(
          404,
          "cosmetic_not_found",
          "Profilschmuck nicht im Inventar gefunden.",
        );
      }
      setEquipped(tx, profileId, entry.id, entry.item.kind, !entry.active);
      return { active: !entry.active };
    },
    { behavior: "immediate" },
  );
}

function validateTafelText(raw: string | undefined): string {
  const cleaned = typeof raw === "string" ? cleanTafelText(raw) : "";
  if (!cleaned) {
    throw new CoinError(
      400,
      "text_required",
      "Bitte gib einen Text für deine Tafel ein.",
    );
  }
  if (cleaned.length > tafelTextMaxLength) {
    throw new CoinError(
      400,
      "invalid_input",
      `Der Tafeltext darf höchstens ${tafelTextMaxLength} Zeichen lang sein.`,
    );
  }
  return cleaned;
}

export function purchaseItem(
  db: AppDatabase,
  profileId: number,
  itemId: string,
  input: PurchaseInput,
  nowMs = Date.now(),
) {
  const { text, personalization, design } = input;
  return db.transaction(
    (tx) => {
      const item = tx
        .select()
        .from(shopItems)
        .where(eq(shopItems.id, itemId))
        .get();
      const skinId = item && skinProductId(item);
      if (
        !item ||
        item.kind === "confetti" ||
        (item.kind === "skin" && !skinId) ||
        (item.kind === "login-effect" &&
          !Object.hasOwn(loginEffectProducts, item.id)) ||
        !Number.isSafeInteger(item.price) ||
        item.price < 0
      ) {
        throw new CoinError(404, "item_not_found", "Artikel nicht gefunden.");
      }
      const effectId = loginEffectId(item);
      if (!effectId && input.loginEffectMode !== undefined) {
        throw new CoinError(
          400,
          "invalid_input",
          "Die Kaufart gilt nur für Login-Effekte.",
        );
      }
      const mode = effectId ? (input.loginEffectMode ?? "once") : null;
      const price = mode ? coinRules.prices.loginEffect[mode] : item.price;
      const purchasedAt = new Date(nowMs).toISOString();
      if (
        (skinId && listUnlockedSkins(tx, profileId).includes(skinId)) ||
        readInventory(tx, profileId).some(
          (entry) =>
            (loginEffectId(entry.item) ?? entry.item.id) === item.id &&
            entry.loginEffectMode === mode &&
            stillOwned(entry, purchasedAt),
        )
      ) {
        throw new CoinError(
          409,
          "item_owned",
          skinId
            ? "Dieser Skin ist bereits freigeschaltet."
            : "Der Artikel befindet sich bereits im Inventar.",
        );
      }
      const cleanedText =
        item.kind === "spotlight" ? validateTafelText(text) : null;
      const savedPersonalization: PersonalValues | null =
        item.kind === "spotlight"
          ? normalizeTafelDesign(design)
          : resolvePersonalization(item.personal, personalization);
      checkFunds(tx, profileId, price);
      const ledgerId = book(tx, {
        profileId,
        actorId: profileId,
        amount: -price,
        kind: "purchase",
        memo: item.name,
        createdAt: purchasedAt,
      });
      const expiresAt =
        item.kind === "spotlight"
          ? new Date(nowMs + coinRules.spotlightMs).toISOString()
          : null;
      const { id } = tx
        .insert(inventory)
        .values({
          profileId,
          itemId,
          ledgerId,
          text: expiresAt ? cleanedText : null,
          personalization: savedPersonalization,
          purchasedAt,
          expiresAt,
          loginEffectMode: mode,
        })
        .returning({ id: inventory.id })
        .get();
      if (isCosmetic(item.kind))
        setEquipped(tx, profileId, id, item.kind, true);
      if (skinId) unlockSkin(tx, profileId, skinId);
      return { id };
    },
    { behavior: "immediate" },
  );
}

export function updateSpotlightTafel(
  db: AppDatabase,
  profileId: number,
  entryId: number,
  text: string,
  design: TafelDesign,
  nowMs = Date.now(),
) {
  return db.transaction(
    (tx) => {
      const entry = readInventory(tx, profileId).find(
        ({ id }) => id === entryId,
      );
      if (entry?.item.kind !== "spotlight") {
        throw new CoinError(
          404,
          "tafel_not_found",
          "Eigene Tafel nicht im Inventar gefunden.",
        );
      }
      const nowIso = new Date(nowMs).toISOString();
      if (!entry.expiresAt || entry.expiresAt <= nowIso) {
        throw new CoinError(
          409,
          "tafel_expired",
          "Diese 24-Stunden-Tafel ist bereits abgelaufen und kann nicht mehr bearbeitet werden.",
        );
      }
      const cleanedText = validateTafelText(text);
      const normalizedDesign = normalizeTafelDesign(design);
      tx.update(inventory)
        .set({
          text: cleanedText,
          personalization: normalizedDesign,
        })
        .where(eq(inventory.id, entry.id))
        .run();
      return {
        id: entry.id,
        text: cleanedText,
        design: normalizedDesign,
        format: normalizeTafelFormat(entry.item.value),
        expiresAt: entry.expiresAt,
      };
    },
    { behavior: "immediate" },
  );
}

export function setActiveLoginEffect(
  db: AppDatabase,
  profileId: number,
  effectId: LoginEffectId | null,
) {
  return db.transaction(
    (tx) => {
      const now = new Date().toISOString();
      const effects = readInventory(tx, profileId).filter(
        (entry) =>
          entry.loginEffectMode === "permanent" && stillOwned(entry, now),
      );
      const selected = effects.find(
        (entry) => loginEffectId(entry.item) === effectId,
      );
      if (effectId !== null && !selected) {
        throw new CoinError(
          404,
          "effect_not_owned",
          "Dieser Login-Effekt ist nicht dauerhaft im Inventar.",
        );
      }
      if (selected) {
        setEquipped(tx, profileId, selected.id, "login-effect", true);
      } else {
        const current = effects.find((entry) => entry.active);
        if (current)
          setEquipped(tx, profileId, current.id, "login-effect", false);
      }
      return { effectId };
    },
    { behavior: "immediate" },
  );
}

export function readLoginEffectEnabled(
  db: Pick<AppDatabase, "select">,
  profileId: number,
) {
  const state = db
    .select({ enabled: accountState.loginEffectEnabled })
    .from(accountState)
    .where(eq(accountState.profileId, profileId))
    .get();
  return state?.enabled ?? true;
}

export function setLoginEffectEnabled(
  db: AppDatabase,
  profileId: number,
  enabled: boolean,
) {
  db.insert(accountState)
    .values({ profileId, loginEffectEnabled: enabled })
    .onConflictDoUpdate({
      target: accountState.profileId,
      set: { loginEffectEnabled: enabled },
    })
    .run();
  return { enabled };
}

export function claimLoginEffect(
  db: AppDatabase,
  profileId: number,
  sessionId: string,
  confettiOnly = false,
) {
  return db.transaction(
    (tx) => {
      const session = tx
        .select({ createdAt: sessions.createdAt })
        .from(sessions)
        .where(
          and(eq(sessions.id, sessionId), eq(sessions.profileId, profileId)),
        )
        .get();
      if (!session) return null;
      const claimed = tx
        .select({ sessionId: loginEffectClaims.sessionId })
        .from(loginEffectClaims)
        .where(eq(loginEffectClaims.sessionId, sessionId))
        .get();
      if (claimed) return null;

      const now = new Date().toISOString();
      const effects = readInventory(tx, profileId).filter(
        (entry) =>
          entry.loginEffectMode &&
          entry.purchasedAt <= session.createdAt &&
          stillOwned(entry, now),
      );
      const once = effects
        .reverse()
        .find(
          (entry) =>
            entry.loginEffectMode === "once" &&
            (!confettiOnly || loginEffectId(entry.item) === "confetti"),
        );
      // Der Schalter unterdrückt nur den automatischen dauerhaften Effekt;
      // einmalige Effekte sind eine bewusste Aktion und zählen weiter.
      const permanent =
        confettiOnly || !readLoginEffectEnabled(tx, profileId)
          ? undefined
          : effects.find(
              (entry) => entry.loginEffectMode === "permanent" && entry.active,
            );
      const selected = once ?? permanent;
      if (!selected) return null;

      tx.insert(loginEffectClaims).values({ sessionId }).run();
      if (once) {
        tx.update(inventory)
          .set({ usedAt: now })
          .where(eq(inventory.id, once.id))
          .run();
      }
      const effectId = loginEffectId(selected.item);
      return effectId
        ? { effectId, mode: once ? ("once" as const) : ("permanent" as const) }
        : null;
    },
    { behavior: "immediate" },
  );
}

export function readBoard(db: AppDatabase, nowMs = Date.now()) {
  const ranking = db
    .select({
      slug: profiles.slug,
      name: profiles.name,
      photo: profiles.photo,
      ...totals(),
    })
    .from(profiles)
    .leftJoin(ledger, eq(ledger.profileId, profiles.id))
    .groupBy(profiles.id)
    .all()
    .map((profile) => ({ ...profile, title: titleForEarned(profile.earned) }))
    .sort(
      (a, b) =>
        b.earned - a.earned ||
        b.balance - a.balance ||
        a.name.localeCompare(b.name, "de"),
    );

  const nowIso = new Date(nowMs).toISOString();
  const spotlights = db
    .select({
      id: inventory.id,
      name: profiles.name,
      slug: profiles.slug,
      text: inventory.text,
      expiresAt: inventory.expiresAt,
      value: shopItems.value,
      personalization: inventory.personalization,
    })
    .from(inventory)
    .innerJoin(shopItems, eq(inventory.itemId, shopItems.id))
    .innerJoin(profiles, eq(inventory.profileId, profiles.id))
    .where(
      and(eq(shopItems.kind, "spotlight"), gt(inventory.expiresAt, nowIso)),
    )
    .orderBy(desc(inventory.id))
    .all()
    .map(({ value, personalization, ...row }) => ({
      ...row,
      format: normalizeTafelFormat(value),
      design: normalizeTafelDesign(personalization),
    }));

  const rawCosmetics = db
    .select({
      slug: profiles.slug,
      kind: shopItems.kind,
      value: shopItems.value,
    })
    .from(inventory)
    .innerJoin(shopItems, eq(inventory.itemId, shopItems.id))
    .innerJoin(profiles, eq(inventory.profileId, profiles.id))
    .where(eq(inventory.active, true))
    .all();

  const cosmetics: ActiveCosmetic[] = [];
  for (const { slug, kind, value } of rawCosmetics) {
    if (kind === "frame" && isProfileFrame(value)) {
      cosmetics.push({ slug, kind: "frame", value });
    } else if (kind === "name-color" && isNameColor(value)) {
      cosmetics.push({ slug, kind: "name-color", value });
    } else if (kind === "name-style" && isNameStyle(value)) {
      cosmetics.push({ slug, kind: "name-style", value });
    }
  }

  return { ranking, spotlights, cosmetics };
}
