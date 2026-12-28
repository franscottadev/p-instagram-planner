import { randomUUID } from "node:crypto";
import type { Db } from "../db.ts";

// What the agent proposed (cards) and the files it changed (to undo them). The `ai_threads` rows are the agent sessions;
// the table names come from the first version and are kept so no data has to move.
export type ProposalKind = "create_draft" | "schedule_post" | "unschedule_post" | "fs_delete" | "fs_move" | "fs_overwrite" | "template_overwrite" | "setup_business" | "update_app" | "style_overwrite";
export type Proposal = { id: string; thread_id: string; kind: ProposalKind; payload: Record<string, unknown>; status: "pending" | "accepted" | "rejected" | "failed"; result: Record<string, unknown> | null; created_at: string; updated_at: string };
export type Change = { id: number; thread_id: string; op: "create" | "edit" | "delete" | "move"; path: string; to_path: string | null; snapshot: string | null; undone: boolean; created_at: string };

const iso = (d = new Date()) => d.toISOString();

export function ensureSession(db: Db, id: string, now = new Date()): void {
  db.prepare("INSERT OR IGNORE INTO ai_threads (id, title, created_at, updated_at) VALUES (?, 'Agente', ?, ?)").run(id, iso(now), iso(now));
}

type RawProposal = Omit<Proposal, "payload" | "result"> & { payload: string; result: string | null };
const hydrateProposal = (r: RawProposal): Proposal => ({ ...r, payload: JSON.parse(r.payload), result: r.result ? JSON.parse(r.result) : null });

export function addProposal(db: Db, sessionId: string, kind: ProposalKind, payload: Record<string, unknown>, now = new Date()): Proposal {
  const id = randomUUID();
  db.prepare("INSERT INTO ai_proposals (id, thread_id, kind, payload, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)").run(id, sessionId, kind, JSON.stringify(payload), iso(now), iso(now));
  return getProposal(db, id)!;
}
export const getProposal = (db: Db, id: string): Proposal | null => {
  const r = db.prepare("SELECT * FROM ai_proposals WHERE id = ?").get(id) as RawProposal | undefined;
  return r ? hydrateProposal(r) : null;
};
/** Pending ones first, then the latest resolved. */
export const recentProposals = (db: Db, limit = 40): Proposal[] =>
  (db.prepare("SELECT * FROM ai_proposals ORDER BY status <> 'pending', created_at DESC, rowid DESC LIMIT ?").all(limit) as RawProposal[]).map(hydrateProposal);
export const pendingCards = (db: Db): number => (db.prepare("SELECT COUNT(*) AS n FROM ai_proposals WHERE status = 'pending'").get() as { n: number }).n;
export function setProposal(db: Db, id: string, status: Proposal["status"], result: Record<string, unknown> | null = null, now = new Date()): void {
  db.prepare("UPDATE ai_proposals SET status = ?, result = ?, updated_at = ? WHERE id = ?").run(status, result ? JSON.stringify(result) : null, iso(now), id);
}

export function addChange(db: Db, c: { threadId: string; op: Change["op"]; path: string; toPath?: string | null; snapshot?: string | null }, now = new Date()): number {
  const r = db.prepare("INSERT INTO ai_changes (thread_id, op, path, to_path, snapshot, created_at) VALUES (?, ?, ?, ?, ?, ?)").run(c.threadId, c.op, c.path, c.toPath ?? null, c.snapshot ?? null, iso(now));
  return Number(r.lastInsertRowid);
}
type RawChange = Omit<Change, "undone"> & { undone: number };
const hydrateChange = (r: RawChange): Change => ({ ...r, undone: r.undone === 1 });
export const getChange = (db: Db, id: number): Change | null => { const r = db.prepare("SELECT * FROM ai_changes WHERE id = ?").get(id) as RawChange | undefined; return r ? hydrateChange(r) : null; };
export const recentChanges = (db: Db, limit = 30): Change[] => (db.prepare("SELECT * FROM ai_changes ORDER BY id DESC LIMIT ?").all(limit) as RawChange[]).map(hydrateChange);
export const markUndone = (db: Db, id: number): void => { db.prepare("UPDATE ai_changes SET undone = 1 WHERE id = ?").run(id); };
/** The agent made this file in this session (so replacing it needs no confirmation). */
export const createdInSession = (db: Db, sessionId: string, path: string): boolean =>
  !!db.prepare("SELECT 1 FROM ai_changes WHERE thread_id = ? AND op = 'create' AND path = ? AND undone = 0").get(sessionId, path);
