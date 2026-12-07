export const MAX_MESSAGE_LENGTH = 2000;

export interface MessageRow {
  id: string;
  sender_id: string;
  recipient_id: string;
  body: string;
  created_at: string;
  read_at: string | null;
}

export interface ConversationSummary {
  partnerId: string;
  last: MessageRow;
  unread: number;
}

export type FollowStatus = "pending" | "accepted";

/** How the signed-in user relates to another profile, from the two follow rows. */
export type Relation = "mutual" | "requested" | "incoming" | "following" | "follower" | "none";

export function parseFollowStatus(value: string | null): FollowStatus | null {
  if (value === "pending" || value === "accepted") {
    return value;
  }
  return null;
}

export function relationOf(iFollow: FollowStatus | null, followsMe: FollowStatus | null): Relation {
  if (iFollow === "accepted" && followsMe === "accepted") {
    return "mutual";
  }
  if (iFollow === "pending") {
    return "requested";
  }
  if (followsMe === "pending") {
    return "incoming";
  }
  if (iFollow === "accepted") {
    return "following";
  }
  if (followsMe === "accepted") {
    return "follower";
  }
  return "none";
}

export function validateMessageBody(text: string): string | null {
  const trimmed = text.trim();
  if (trimmed === "") {
    return "Escreva uma mensagem.";
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return `A mensagem pode ter no máximo ${String(MAX_MESSAGE_LENGTH)} caracteres.`;
  }
  return null;
}

// Groups messages (any order) into one summary per conversation partner, newest first.
export function buildConversations(
  rows: ReadonlyArray<MessageRow>,
  me: string,
): Array<ConversationSummary> {
  const byPartner = new Map<string, ConversationSummary>();
  for (const row of rows) {
    const partnerId = row.sender_id === me ? row.recipient_id : row.sender_id;
    const isUnread = row.recipient_id === me && row.read_at === null;
    const current = byPartner.get(partnerId);
    if (current === undefined) {
      byPartner.set(partnerId, { partnerId, last: row, unread: isUnread ? 1 : 0 });
      continue;
    }
    if (isUnread) {
      current.unread += 1;
    }
    if (Date.parse(row.created_at) > Date.parse(current.last.created_at)) {
      current.last = row;
    }
  }
  return [...byPartner.values()].toSorted(
    (a, b) => Date.parse(b.last.created_at) - Date.parse(a.last.created_at),
  );
}

export function mergeMessages(
  current: ReadonlyArray<MessageRow>,
  incoming: ReadonlyArray<MessageRow>,
): Array<MessageRow> {
  const byId = new Map<string, MessageRow>();
  for (const row of current) {
    byId.set(row.id, row);
  }
  for (const row of incoming) {
    byId.set(row.id, row);
  }
  return [...byId.values()].toSorted(
    (a, b) => Date.parse(a.created_at) - Date.parse(b.created_at),
  );
}

export function isValidUserId(value: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/iu.test(value);
}
