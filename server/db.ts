import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { InsertUser, User, teamAccounts, users } from "../drizzle/schema";
import { ENV } from "./_core/env";

let _db: ReturnType<typeof drizzle> | null = null;
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try { _db = drizzle(process.env.DATABASE_URL); }
    catch (error) { console.warn("[Database] Failed to connect:", error); _db = null; }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = await getUserByOpenId(user.openId);
  const isOwner = Boolean(ENV.ownerOpenId && user.openId === ENV.ownerOpenId);
  const email = user.email?.trim().toLowerCase();
  const invite = !isOwner && email
    ? (await db.select().from(teamAccounts).where(and(eq(sql`LOWER(${teamAccounts.email})`, email), eq(teamAccounts.status, "invited"))).limit(1))[0]
    : undefined;

  const values: InsertUser = { openId: user.openId, name: user.name ?? existing?.name ?? null, email: user.email ?? existing?.email ?? null, loginMethod: user.loginMethod ?? existing?.loginMethod ?? null, lastSignedIn: user.lastSignedIn ?? new Date() };
  if (isOwner) {
    values.role = "admin";
    values.appRole = "ceo";
    values.accountStatus = "active";
  } else if (invite && !existing) {
    values.appRole = invite.appRole;
    values.accountStatus = "active";
    values.role = "user";
  } else if (existing) {
    values.role = existing.role;
    values.appRole = existing.appRole;
    values.accountStatus = existing.accountStatus;
  } else {
    values.role = "user";
    values.appRole = "pending";
    values.accountStatus = "pending";
  }
  await db.insert(users).values(values).onDuplicateKeyUpdate({ set: {
    name: values.name, email: values.email, loginMethod: values.loginMethod,
    lastSignedIn: values.lastSignedIn, role: values.role, appRole: values.appRole,
    accountStatus: values.accountStatus,
  } });
  const saved = await getUserByOpenId(user.openId);
  if (saved && invite && !existing) {
    await db.update(teamAccounts).set({ status: "active", userId: saved.id }).where(eq(teamAccounts.id, invite.id));
  }
}

export async function getUserByOpenId(openId: string): Promise<User | undefined> {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}
