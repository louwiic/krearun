import { randomUUID } from "node:crypto";

type ResendPage<T> = { data: T[]; has_more: boolean };
type Contact = { id: string; email: string; unsubscribed: boolean };
type Segment = { id: string; name: string };
type Broadcast = { id: string; name: string; segment_id: string; status: string };
type ContactImport = { id: string; status: string; counts?: { failed: number } };

type BroadcastResult = { id: string; recipients: number };
const SEGMENT_PREFIX = "Kréarun Newsletter · ";
const terminal = new Set(["sent", "canceled"]);

class ResendRequestError extends Error {
  constructor(readonly status: number) {
    super(`Resend a refusé la requête (${status}).`);
  }
}

export async function sendResendBroadcast(
  apiKey: string,
  campaign: { recipients: string[]; from: string; subject: string; html: string },
  fetchImpl = fetch,
  pause = (milliseconds: number) => new Promise<void>(resolve => setTimeout(resolve, milliseconds)),
): Promise<BroadcastResult> {
  async function request<T>(path: string, method = "GET", data?: object): Promise<T> {
    const headers: Record<string, string> = { Authorization: `Bearer ${apiKey}` };
    let body: BodyInit | undefined;
    if (data instanceof FormData) {
      body = data;
    } else if (data) {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(data);
    }
    const send = () => fetchImpl(`https://api.resend.com${path}`, { method, headers, body, signal: AbortSignal.timeout(10_000) });
    await pause(500);
    let response = await send();
    const retryAfter = Number(response.headers.get("retry-after"));
    if (response.status === 429 && retryAfter > 0 && retryAfter <= 5) {
      await pause(retryAfter * 1000);
      response = await send();
    }
    if (!response.ok) {
      throw new ResendRequestError(response.status);
    }
    return response.status === 204 ? undefined as T : await response.json() as T;
  }

  async function list<T extends { id: string }>(path: string): Promise<T[]> {
    const entries: T[] = [];
    let after = "";
    for (;;) {
      const cursor = after ? `&after=${encodeURIComponent(after)}` : "";
      const result = await request<ResendPage<T>>(`${path}?limit=100${cursor}`);
      entries.push(...result.data);
      if (!result.has_more) return entries;
      const next = result.data.at(-1)?.id;
      if (!next || next === after) throw new Error("Impossible de lire la liste Resend.");
      after = next;
    }
  }

  const contacts = await list<Contact>("/contacts");
  const existing = new Map(contacts.map(contact => [contact.email.toLowerCase(), contact.unsubscribed]));
  const recipients = [...new Set(campaign.recipients.map(email => email.trim().toLowerCase()))]
    .filter(email => existing.get(email) !== true);
  if (!recipients.length) throw new Error("Aucun abonné disponible pour cette campagne.");

  const usage = await request<{ contacts: { used: number; limit: number | null }; segments: { used: number; limit: number | null } }>("/usage");
  const newRecipients = recipients.filter(email => !existing.has(email)).length;
  if (usage.contacts.limit !== null && usage.contacts.used + newRecipients > usage.contacts.limit) {
    throw new Error(`Cette sélection dépasse le quota Resend de ${usage.contacts.limit} contacts.`);
  }

  if (usage.segments.limit !== null && usage.segments.used >= usage.segments.limit) {
    const segments = await list<Segment>("/segments");
    const broadcasts = await list<Broadcast>("/broadcasts");
    const reclaimable = segments.find(segment => {
      if (!segment.name.startsWith(SEGMENT_PREFIX)) return false;
      const linked = broadcasts.filter(broadcast => broadcast.segment_id === segment.id);
      return linked.length > 0 && linked.every(broadcast => broadcast.name === segment.name && terminal.has(broadcast.status));
    });
    if (!reclaimable) throw new Error("Les segments Resend sont occupés. Vérifiez les campagnes en cours dans Resend.");
    await request(`/segments/${encodeURIComponent(reclaimable.id)}`, "DELETE");
  }

  const name = `${SEGMENT_PREFIX}${randomUUID()}`;
  const segment = await request<Segment>("/segments", "POST", { name });
  const removeSegment = () => request(`/segments/${encodeURIComponent(segment.id)}`, "DELETE").catch(() => undefined);
  try {
    const csv = ["Email", ...recipients.map(email => `"${email.replace(/"/g, '""')}"`)].join("\r\n");
    const form = new FormData();
    form.set("file", new Blob([csv], { type: "text/csv" }), "abonnes.csv");
    form.set("column_map", JSON.stringify({ email: "Email" }));
    form.set("on_conflict", "upsert");
    form.set("segments", JSON.stringify([{ id: segment.id }]));
    const upload = await request<{ id: string }>("/contacts/imports", "POST", form);
    let status: ContactImport | undefined;
    for (let attempt = 0; attempt < 18; attempt++) {
      status = await request<ContactImport>(`/contacts/imports/${encodeURIComponent(upload.id)}`);
      if (["completed", "failed", "canceled"].includes(status.status)) break;
      await pause(650);
    }
    if (status?.status !== "completed" || status.counts?.failed) throw new Error("Resend n’a pas importé toute la sélection. Aucun envoi de campagne n’a été déclenché.");
    const members = await list<Contact>(`/segments/${encodeURIComponent(segment.id)}/contacts`);
    const selected = new Set(recipients);
    if (members.length !== selected.size || members.some(member => !selected.has(member.email.toLowerCase()))) {
      throw new Error("Le segment Resend ne correspond pas à la sélection. Aucun envoi de campagne n’a été déclenché.");
    }
  } catch (error) {
    await removeSegment();
    throw error;
  }

  let broadcast: Broadcast;
  try {
    broadcast = await request<Broadcast>("/broadcasts", "POST", {
      name,
      segment_id: segment.id,
      from: campaign.from,
      subject: campaign.subject,
      html: campaign.html,
    });
  } catch (error) {
    if (error instanceof ResendRequestError && error.status < 500) await removeSegment();
    throw error;
  }
  const broadcastPath = `/broadcasts/${encodeURIComponent(broadcast.id)}`;
  try {
    await request(`${broadcastPath}/send`, "POST", {});
  } catch (error) {
    const status = await request<Broadcast>(broadcastPath).catch(() => undefined);
    if (status?.status === "draft" && error instanceof ResendRequestError && error.status < 500 && error.status !== 409) {
      await request(broadcastPath, "DELETE").then(removeSegment).catch(() => undefined);
      throw error;
    }
    if (!status || !["queued", "sent", "processing"].includes(status.status)) {
      throw new Error(`Impossible de confirmer la mise en file. Vérifiez la campagne ${broadcast.id} dans Resend avant de relancer.`);
    }
  }
  return { id: broadcast.id, recipients: recipients.length };
}
