// server/_core/app.ts
import express2 from "express";
import { createExpressMiddleware } from "@trpc/server/adapters/express";

// shared/const.ts
var COOKIE_NAME = "webdev_app_session";
var ONE_YEAR_MS = 1e3 * 60 * 60 * 24 * 365;
var AXIOS_TIMEOUT_MS = 3e4;
var UNAUTHED_ERR_MSG = "Please login (10001)";
var NOT_ADMIN_ERR_MSG = "You do not have required permission (10002)";
var OAUTH_STATE_COOKIE = "__Host-oauth_state";
var decodeOAuthState = (state) => {
  let decoded;
  try {
    decoded = atob(state);
  } catch {
    return { redirectUri: "" };
  }
  try {
    const parsed = JSON.parse(decoded);
    if (parsed && typeof parsed.redirectUri === "string") return parsed;
  } catch {
  }
  return { redirectUri: decoded };
};

// server/_core/oauth.ts
import { parse as parseCookieHeader2 } from "cookie";

// server/db.ts
import { and, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";

// drizzle/schema.ts
import { int, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";
var users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  appRole: mysqlEnum("appRole", ["ceo", "manager", "employee", "pending"]).default("pending").notNull(),
  accountStatus: mysqlEnum("accountStatus", ["active", "pending", "suspended"]).default("pending").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull()
});
var teamAccounts = mysqlTable("team_accounts", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  fullName: varchar("fullName", { length: 160 }).notNull(),
  appRole: mysqlEnum("appRole", ["manager", "employee"]).notNull(),
  status: mysqlEnum("status", ["invited", "active", "suspended", "removed"]).default("invited").notNull(),
  userId: int("userId"),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var attendance = mysqlTable("attendance", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  workDate: varchar("workDate", { length: 10 }).notNull(),
  status: mysqlEnum("status", ["not_checked_in", "checked_in", "late", "checked_out", "missing_checkout", "approved_leave", "weekly_holiday"]).default("not_checked_in").notNull(),
  checkInAt: timestamp("checkInAt"),
  checkOutAt: timestamp("checkOutAt"),
  lateExplanation: text("lateExplanation"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var tasks = mysqlTable("tasks", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 240 }).notNull(),
  instructions: text("instructions").notNull(),
  assignedTo: int("assignedTo").notNull(),
  priority: mysqlEnum("priority", ["low", "normal", "high", "urgent"]).default("normal").notNull(),
  status: mysqlEnum("status", ["not_started", "in_progress", "blocked", "submitted", "needs_changes", "approved"]).default("not_started").notNull(),
  assignmentDate: varchar("assignmentDate", { length: 10 }).notNull(),
  startDate: varchar("startDate", { length: 10 }),
  deadlineAt: timestamp("deadlineAt"),
  expectedResult: text("expectedResult"),
  acceptanceCriteria: text("acceptanceCriteria"),
  referencesText: text("referencesText"),
  attachmentsText: text("attachmentsText"),
  acknowledgedAt: timestamp("acknowledgedAt"),
  completionNotes: text("completionNotes"),
  reviewNote: text("reviewNote"),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var taskFiles = mysqlTable("task_files", {
  id: int("id").autoincrement().primaryKey(),
  taskId: int("taskId").notNull(),
  uploadedBy: int("uploadedBy").notNull(),
  fileName: varchar("fileName", { length: 240 }).notNull(),
  contentType: varchar("contentType", { length: 120 }).notNull(),
  storageKey: varchar("storageKey", { length: 500 }).notNull(),
  stableUrl: varchar("stableUrl", { length: 600 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});
var dailyReports = mysqlTable("daily_reports", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  workDate: varchar("workDate", { length: 10 }).notNull(),
  dailyPlan: text("dailyPlan").notNull(),
  completed: text("completed").notNull(),
  currentWork: text("currentWork").notNull(),
  unfinished: text("unfinished").notNull(),
  unfinishedReason: text("unfinishedReason").notNull(),
  problems: text("problems").notNull(),
  nextWork: text("nextWork").notNull(),
  evidence: text("evidence"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
}, (table) => [uniqueIndex("daily_reports_user_date_unique").on(table.userId, table.workDate)]);
var leaveRequests = mysqlTable("leave_requests", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  startDate: varchar("startDate", { length: 10 }).notNull(),
  endDate: varchar("endDate", { length: 10 }).notNull(),
  reason: text("reason"),
  handover: text("handover"),
  status: mysqlEnum("status", ["pending", "approved", "rejected", "escalated"]).default("pending").notNull(),
  decisionNote: text("decisionNote"),
  decidedBy: int("decidedBy"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var announcements = mysqlTable("announcements", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 240 }).notNull(),
  body: text("body").notNull(),
  kind: mysqlEnum("kind", ["company", "task_update", "deadline", "notice"]).default("company").notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});
var systemSettings = mysqlTable("system_settings", {
  key: varchar("key", { length: 120 }).primaryKey(),
  value: text("value").notNull(),
  updatedBy: int("updatedBy").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull()
});
var auditEvents = mysqlTable("audit_events", {
  id: int("id").autoincrement().primaryKey(),
  actorId: int("actorId").notNull(),
  actorName: varchar("actorName", { length: 160 }).notNull(),
  action: varchar("action", { length: 120 }).notNull(),
  entityType: varchar("entityType", { length: 80 }).notNull(),
  entityId: int("entityId"),
  details: text("details"),
  createdAt: timestamp("createdAt").defaultNow().notNull()
});

// server/_core/env.ts
var ENV = {
  get appId() {
    return process.env.MANUS_PROJECT_ID ?? "";
  },
  get cookieSecret() {
    return process.env.MANUS_JWT_SECRET ?? "";
  },
  get databaseUrl() {
    return process.env.DATABASE_URL ?? "";
  },
  get oAuthServerUrl() {
    return process.env.MANUS_OAUTH_API_URL ?? "";
  },
  // Preserve the legacy hint when supplied; otherwise roles remain application data.
  get ownerOpenId() {
    return process.env.OWNER_OPEN_ID ?? "";
  },
  get isProduction() {
    return process.env.NODE_ENV === "production";
  },
  get forgeApiUrl() {
    return process.env.MANUS_API_URL ?? "";
  },
  get forgeApiKey() {
    return process.env.MANUS_API_KEY ?? "";
  },
  get supabaseUrl() {
    return process.env.SUPABASE_URL ?? "";
  },
  get supabasePublishableKey() {
    return process.env.SUPABASE_PUBLISHABLE_KEY ?? "";
  }
};

// server/db.ts
var _db = null;
async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}
async function upsertUser(user) {
  if (!user.openId) throw new Error("User openId is required for upsert");
  const db = await getDb();
  if (!db) throw new Error("Database is not available");
  const existing = await getUserByOpenId(user.openId);
  const isOwner = Boolean(ENV.ownerOpenId && user.openId === ENV.ownerOpenId);
  const email = user.email?.trim().toLowerCase();
  const invite = !isOwner && email ? (await db.select().from(teamAccounts).where(and(eq(sql`LOWER(${teamAccounts.email})`, email), eq(teamAccounts.status, "invited"))).limit(1))[0] : void 0;
  const values = { openId: user.openId, name: user.name ?? existing?.name ?? null, email: user.email ?? existing?.email ?? null, loginMethod: user.loginMethod ?? existing?.loginMethod ?? null, lastSignedIn: user.lastSignedIn ?? /* @__PURE__ */ new Date() };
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
    name: values.name,
    email: values.email,
    loginMethod: values.loginMethod,
    lastSignedIn: values.lastSignedIn,
    role: values.role,
    appRole: values.appRole,
    accountStatus: values.accountStatus
  } });
  const saved = await getUserByOpenId(user.openId);
  if (saved && invite && !existing) {
    await db.update(teamAccounts).set({ status: "active", userId: saved.id }).where(eq(teamAccounts.id, invite.id));
  }
}
async function getUserByOpenId(openId) {
  const db = await getDb();
  if (!db) return void 0;
  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);
  return result[0];
}

// server/_core/cookies.ts
function getSessionCookieOptions(_req) {
  return { httpOnly: true, path: "/", sameSite: "none", secure: true };
}

// shared/_core/errors.ts
var HttpError = class extends Error {
  constructor(statusCode, message) {
    super(message);
    this.statusCode = statusCode;
    this.name = "HttpError";
  }
};
var ForbiddenError = (msg) => new HttpError(403, msg);

// server/_core/sdk.ts
import axios from "axios";
import { parse as parseCookieHeader } from "cookie";
import { SignJWT, jwtVerify } from "jose";
var isNonEmptyString = (value) => typeof value === "string" && value.length > 0;
var EXCHANGE_TOKEN_PATH = `/webdev.v1.WebDevAuthPublicService/ExchangeToken`;
var GET_USER_INFO_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfo`;
var GET_USER_INFO_WITH_JWT_PATH = `/webdev.v1.WebDevAuthPublicService/GetUserInfoWithJwt`;
var OAuthService = class {
  constructor(client2) {
    this.client = client2;
    console.log("[OAuth] Initialized with baseURL:", ENV.oAuthServerUrl);
    if (!ENV.oAuthServerUrl) {
      console.error(
        "[OAuth] ERROR: MANUS_OAUTH_API_URL is not configured! Set MANUS_OAUTH_API_URL environment variable."
      );
    }
  }
  decodeState(state) {
    return decodeOAuthState(state).redirectUri;
  }
  async getTokenByCode(code, state) {
    const payload = {
      clientId: ENV.appId,
      grantType: "authorization_code",
      code,
      redirectUri: this.decodeState(state)
    };
    const { data } = await this.client.post(
      EXCHANGE_TOKEN_PATH,
      payload
    );
    return data;
  }
  async getUserInfoByToken(token) {
    const { data } = await this.client.post(
      GET_USER_INFO_PATH,
      {
        accessToken: token.accessToken
      }
    );
    return data;
  }
};
var createOAuthHttpClient = () => axios.create({
  baseURL: ENV.oAuthServerUrl,
  timeout: AXIOS_TIMEOUT_MS
});
var SDKServer = class {
  client;
  oauthService;
  constructor(client2 = createOAuthHttpClient()) {
    this.client = client2;
    this.oauthService = new OAuthService(this.client);
  }
  deriveLoginMethod(platforms, fallback) {
    if (fallback && fallback.length > 0) return fallback;
    if (!Array.isArray(platforms) || platforms.length === 0) return null;
    const set = new Set(
      platforms.filter((p) => typeof p === "string")
    );
    if (set.has("REGISTERED_PLATFORM_EMAIL")) return "email";
    if (set.has("REGISTERED_PLATFORM_GOOGLE")) return "google";
    if (set.has("REGISTERED_PLATFORM_APPLE")) return "apple";
    if (set.has("REGISTERED_PLATFORM_MICROSOFT") || set.has("REGISTERED_PLATFORM_AZURE"))
      return "microsoft";
    if (set.has("REGISTERED_PLATFORM_GITHUB")) return "github";
    const first = Array.from(set)[0];
    return first ? first.toLowerCase() : null;
  }
  /**
   * Exchange OAuth authorization code for access token
   * @example
   * const tokenResponse = await sdk.exchangeCodeForToken(code, state);
   */
  async exchangeCodeForToken(code, state) {
    return this.oauthService.getTokenByCode(code, state);
  }
  /**
   * Get user information using access token
   * @example
   * const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
   */
  async getUserInfo(accessToken) {
    const data = await this.oauthService.getUserInfoByToken({
      accessToken
    });
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  parseCookies(cookieHeader) {
    if (!cookieHeader) {
      return /* @__PURE__ */ new Map();
    }
    const parsed = parseCookieHeader(cookieHeader);
    return new Map(Object.entries(parsed));
  }
  getSessionSecret() {
    const secret = ENV.cookieSecret;
    if (!secret) throw new Error("MANUS_JWT_SECRET is unavailable");
    return new TextEncoder().encode(secret);
  }
  /**
   * Create a session token for a Manus user openId
   * @example
   * const sessionToken = await sdk.createSessionToken(userInfo.openId);
   */
  async createSessionToken(openId, options = {}) {
    return this.signSession(
      {
        openId,
        appId: ENV.appId,
        name: options.name || ""
      },
      options
    );
  }
  async signSession(payload, options = {}) {
    const issuedAt = Date.now();
    const expiresInMs = options.expiresInMs ?? ONE_YEAR_MS;
    const expirationSeconds = Math.floor((issuedAt + expiresInMs) / 1e3);
    const secretKey = this.getSessionSecret();
    return new SignJWT({
      openId: payload.openId,
      appId: payload.appId,
      name: payload.name
    }).setProtectedHeader({ alg: "HS256", typ: "JWT" }).setIssuedAt(Math.floor(issuedAt / 1e3)).setExpirationTime(expirationSeconds).sign(secretKey);
  }
  async verifySession(cookieValue) {
    if (!cookieValue) {
      console.warn("[Auth] Missing session cookie");
      return null;
    }
    try {
      const secretKey = this.getSessionSecret();
      const { payload } = await jwtVerify(cookieValue, secretKey, {
        algorithms: ["HS256"]
      });
      const { openId, appId, name, iat } = payload;
      if (!isNonEmptyString(openId) || (!isNonEmptyString(appId) || appId !== ENV.appId) || typeof name !== "string") {
        console.warn("[Auth] Session payload missing required fields");
        return null;
      }
      return {
        openId,
        appId,
        name,
        issuedAt: typeof iat === "number" ? iat : void 0
      };
    } catch (error) {
      console.warn("[Auth] Session verification failed", String(error));
      return null;
    }
  }
  async getUserInfoWithJwt(jwtToken) {
    const payload = {
      jwtToken,
      projectId: ENV.appId
    };
    const { data } = await this.client.post(
      GET_USER_INFO_WITH_JWT_PATH,
      payload
    );
    const loginMethod = this.deriveLoginMethod(
      data?.platforms,
      data?.platform ?? data.platform ?? null
    );
    return {
      ...data,
      platform: loginMethod,
      loginMethod
    };
  }
  async authenticateRequest(req) {
    const cookies = this.parseCookies(req.headers.cookie);
    let sessionToken = cookies.get(COOKIE_NAME);
    if (!sessionToken && req.path.startsWith("/api/scheduled/")) {
      const ticket = cookies.get("app_session_id");
      const identity = await this.verifySession(ticket);
      if (identity?.openId.startsWith(CRON_OPEN_ID_PREFIX)) sessionToken = ticket;
    }
    if (!sessionToken) {
      const authHeader = req.headers.authorization;
      if (typeof authHeader === "string" && authHeader.startsWith("Bearer ")) {
        sessionToken = authHeader.slice(7);
      }
    }
    const session = await this.verifySession(sessionToken);
    if (!session) {
      throw ForbiddenError("Invalid session cookie");
    }
    if (session.openId.startsWith(CRON_OPEN_ID_PREFIX)) {
      const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
      const taskUid = userInfo.taskUid ?? null;
      if (!taskUid) {
        throw ForbiddenError("Cron session missing task_uid");
      }
      return buildCronUser(userInfo);
    }
    const sessionUserId = session.openId;
    const signedInAt = /* @__PURE__ */ new Date();
    let user = await getUserByOpenId(sessionUserId);
    if (!user) {
      try {
        const userInfo = await this.getUserInfoWithJwt(sessionToken ?? "");
        await upsertUser({
          openId: userInfo.openId,
          name: userInfo.name || null,
          email: userInfo.email ?? null,
          loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
          lastSignedIn: signedInAt
        });
        user = await getUserByOpenId(userInfo.openId);
      } catch (error) {
        console.error("[Auth] Failed to sync user from OAuth:", error);
        throw ForbiddenError("Failed to sync user info");
      }
    }
    if (!user) {
      throw ForbiddenError("User not found");
    }
    await upsertUser({
      openId: user.openId,
      lastSignedIn: signedInAt
    });
    return { ...user, sessionIssuedAt: new Date((session.issuedAt ?? 0) * 1e3) };
  }
};
var CRON_OPEN_ID_PREFIX = "cron_";
function buildCronUser(userInfo) {
  const now = /* @__PURE__ */ new Date();
  return {
    id: -1,
    openId: userInfo.openId,
    name: userInfo.name || "Manus Scheduled Task",
    email: null,
    loginMethod: null,
    role: "user",
    createdAt: now,
    updatedAt: now,
    lastSignedIn: now,
    sessionIssuedAt: now,
    taskUid: userInfo.taskUid ?? void 0,
    isCron: true
  };
}
var sdk = new SDKServer();

// server/_core/oauth.ts
function getQueryParam(req, key) {
  const value = req.query[key];
  return typeof value === "string" ? value : void 0;
}
function registerOAuthRoutes(app) {
  app.get("/api/oauth/callback", async (req, res) => {
    const code = getQueryParam(req, "code");
    const state = getQueryParam(req, "state");
    if (!code || !state) {
      res.status(400).json({ error: "code and state are required" });
      return;
    }
    const { nonce } = decodeOAuthState(state);
    const expectedNonce = parseCookieHeader2(req.headers.cookie ?? "")[OAUTH_STATE_COOKIE];
    if (!nonce || nonce !== expectedNonce) {
      res.status(403).json({ error: "invalid oauth state" });
      return;
    }
    res.clearCookie(OAUTH_STATE_COOKIE, { path: "/", secure: true, sameSite: "none" });
    try {
      const tokenResponse = await sdk.exchangeCodeForToken(code, state);
      const userInfo = await sdk.getUserInfo(tokenResponse.accessToken);
      if (!userInfo.openId) {
        res.status(400).json({ error: "openId missing from user info" });
        return;
      }
      await upsertUser({
        openId: userInfo.openId,
        name: userInfo.name || null,
        email: userInfo.email ?? null,
        loginMethod: userInfo.loginMethod ?? userInfo.platform ?? null,
        lastSignedIn: /* @__PURE__ */ new Date()
      });
      const sessionToken = await sdk.createSessionToken(userInfo.openId, {
        name: userInfo.name || "",
        expiresInMs: ONE_YEAR_MS
      });
      const cookieOptions = getSessionCookieOptions(req);
      res.cookie(COOKIE_NAME, sessionToken, { ...cookieOptions, maxAge: ONE_YEAR_MS });
      res.redirect(302, "/");
    } catch (error) {
      console.error("[OAuth] Callback failed", error instanceof Error ? error.message : "unknown error");
      res.status(500).json({ error: "OAuth callback failed" });
    }
  });
}

// server/_core/publicConfig.ts
function publicPlatformConfig(env = process.env) {
  return {
    projectId: env.MANUS_PROJECT_ID ?? "",
    oauthPortalUrl: env.MANUS_OAUTH_PORTAL_URL ?? "",
    apiUrl: env.MANUS_API_URL ?? "",
    apiBrowserKey: env.MANUS_API_BROWSER_KEY ?? "",
    supabaseUrl: env.SUPABASE_URL ?? "",
    supabasePublishableKey: env.SUPABASE_PUBLISHABLE_KEY ?? ""
  };
}
function publicPlatformScript(env = process.env) {
  const json = JSON.stringify(publicPlatformConfig(env)).replaceAll("<", "\\u003c");
  return `window.__MANUS_CONFIG__=${json};`;
}

// server/_core/systemRouter.ts
import { z } from "zod";

// server/_core/notification.ts
import { TRPCError } from "@trpc/server";
var TITLE_MAX_LENGTH = 1200;
var CONTENT_MAX_LENGTH = 2e4;
var trimValue = (value) => value.trim();
var isNonEmptyString2 = (value) => typeof value === "string" && value.trim().length > 0;
var buildEndpointUrl = (baseUrl) => {
  const normalizedBase = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
  return new URL(
    "webdevtoken.v1.WebDevService/SendNotification",
    normalizedBase
  ).toString();
};
var validatePayload = (input) => {
  if (!isNonEmptyString2(input.title)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification title is required."
    });
  }
  if (!isNonEmptyString2(input.content)) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: "Notification content is required."
    });
  }
  const title = trimValue(input.title);
  const content = trimValue(input.content);
  if (title.length > TITLE_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification title must be at most ${TITLE_MAX_LENGTH} characters.`
    });
  }
  if (content.length > CONTENT_MAX_LENGTH) {
    throw new TRPCError({
      code: "BAD_REQUEST",
      message: `Notification content must be at most ${CONTENT_MAX_LENGTH} characters.`
    });
  }
  return { title, content };
};
async function notifyOwner(payload) {
  const { title, content } = validatePayload(payload);
  if (!ENV.forgeApiUrl) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service URL is not configured."
    });
  }
  if (!ENV.forgeApiKey) {
    throw new TRPCError({
      code: "INTERNAL_SERVER_ERROR",
      message: "Notification service API key is not configured."
    });
  }
  const endpoint = buildEndpointUrl(ENV.forgeApiUrl);
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        accept: "application/json",
        authorization: `Bearer ${ENV.forgeApiKey}`,
        "content-type": "application/json",
        "connect-protocol-version": "1"
      },
      body: JSON.stringify({ title, content })
    });
    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      console.warn(
        `[Notification] Failed to notify owner (${response.status} ${response.statusText})${detail ? `: ${detail}` : ""}`
      );
      return false;
    }
    return true;
  } catch (error) {
    console.warn("[Notification] Error calling notification service:", error);
    return false;
  }
}

// server/_core/trpc.ts
import { initTRPC, TRPCError as TRPCError2 } from "@trpc/server";
import superjson from "superjson";
var t = initTRPC.context().create({ transformer: superjson });
var router = t.router;
var publicProcedure = t.procedure;
var requireUser = t.middleware(async ({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError2({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  return next({ ctx: { ...ctx, user: ctx.user } });
});
var protectedProcedure = t.procedure.use(requireUser);
var requireActive = t.middleware(async ({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError2({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  if (ctx.user.accountStatus !== "active" || ctx.user.appRole === "pending") {
    throw new TRPCError2({ code: "FORBIDDEN", message: "This account is not yet provisioned by the NexoraOS CEO." });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});
var activeProcedure = t.procedure.use(requireActive);
var requireManager = t.middleware(async ({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError2({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  if (ctx.user.accountStatus !== "active" || !["ceo", "manager"].includes(ctx.user.appRole)) {
    throw new TRPCError2({ code: "FORBIDDEN", message: "Manager or CEO access is required." });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});
var managerProcedure = t.procedure.use(requireManager);
var requireCeo = t.middleware(async ({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError2({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  if (ctx.user.accountStatus !== "active" || ctx.user.appRole !== "ceo" || ctx.user.role !== "admin") {
    throw new TRPCError2({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});
var ceoProcedure = t.procedure.use(requireCeo);
var requireCeoStepUp = t.middleware(async ({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError2({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  if (ctx.user.accountStatus !== "active" || ctx.user.appRole !== "ceo" || ctx.user.role !== "admin") {
    throw new TRPCError2({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
  }
  const age = ctx.user.sessionIssuedAt ? Date.now() - ctx.user.sessionIssuedAt.getTime() : Number.POSITIVE_INFINITY;
  if (age > 10 * 60 * 1e3) throw new TRPCError2({ code: "FORBIDDEN", message: "Re-verify the CEO account with Manus sign-in before this sensitive action." });
  return next({ ctx: { ...ctx, user: ctx.user } });
});
var ceoSensitiveProcedure = t.procedure.use(requireCeoStepUp);
var adminProcedure = ceoProcedure;

// server/_core/systemRouter.ts
var systemRouter = router({
  health: publicProcedure.input(
    z.object({
      timestamp: z.number().min(0, "timestamp cannot be negative")
    })
  ).query(() => ({
    ok: true
  })),
  notifyOwner: adminProcedure.input(
    z.object({
      title: z.string().min(1, "title is required"),
      content: z.string().min(1, "content is required")
    })
  ).mutation(async ({ input }) => {
    const delivered = await notifyOwner(input);
    return {
      success: delivered
    };
  })
});

// server/ops.ts
import { z as z2 } from "zod";
import { TRPCError as TRPCError3 } from "@trpc/server";
var BUCKET = "team-evidence";
var defaultPolicy = {
  timezone: "Asia/Dhaka",
  checkInOpen: "13:45",
  checkInClose: "14:00",
  workStart: "14:00",
  workEnd: "18:00",
  fridayEnd: "16:00",
  weeklyHoliday: "Sunday",
  annualLeaveDays: 20,
  legalReviewComplete: false,
  legalReviewNote: "",
  activated: false
};
var todayDhaka = (date = /* @__PURE__ */ new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
var d = (v) => v ? new Date(v) : null;
var taskStatusOut = (s) => ({ completed: "approved", changes_requested: "needs_changes", under_review: "submitted" })[s] ?? s;
var accountStatusOut = (s) => s === "deactivated" ? "suspended" : s;
function client(ctx) {
  if (!ctx.sb) throw new TRPCError3({ code: "UNAUTHORIZED", message: "Please sign in again." });
  return ctx.sb;
}
function fail(error, fallback = "Request failed.") {
  const message = error?.message || fallback;
  const lower = message.toLowerCase();
  let code = "BAD_REQUEST";
  if (lower.includes("role required") || lower.includes("permission denied") || lower.includes("sign-in required") || lower.includes("cannot approve") || lower.includes("cannot decide") || lower.includes("not authorized")) code = "FORBIDDEN";
  else if (error?.code === "23505" || lower.includes("already") || lower.includes("duplicate")) code = "CONFLICT";
  else if (lower.includes("unavailable") || lower.includes("not found") || lower.includes("no open") || lower.includes("not opened") || lower.includes("legal review")) code = "PRECONDITION_FAILED";
  else if (error?.code && /^(5|XX|08)/.test(error.code)) code = "INTERNAL_SERVER_ERROR";
  throw new TRPCError3({ code, message });
}
async function rpc(sb, name, args = {}) {
  const { data, error } = await sb.rpc(name, args);
  if (error) fail(error);
  return data;
}
async function uuidOf(sb, table, seq) {
  const { data, error } = await sb.from(table).select("id").eq("seq", seq).maybeSingle();
  if (error) fail(error);
  if (!data) throw new TRPCError3({ code: "NOT_FOUND", message: "Record not found." });
  return data.id;
}
async function seqOf(sb, table, id) {
  const { data, error } = await sb.from(table).select("seq").eq("id", id).maybeSingle();
  if (error) fail(error);
  return Number(data?.seq ?? 0);
}
async function load(sb, table, columns, build) {
  let q = sb.from(table).select(columns);
  if (build) q = build(q);
  const { data, error } = await q;
  if (error) fail(error);
  return data ?? [];
}
async function policyFor(sb) {
  const { data } = await sb.from("team_settings").select("value").eq("key", "operations").maybeSingle();
  const value = data?.value;
  return value && typeof value === "object" ? { ...defaultPolicy, ...value } : defaultPolicy;
}
var opsRouter = router({
  workspace: activeProcedure.query(async ({ ctx }) => {
    const sb = client(ctx);
    const role = ctx.user.appRole;
    const isLead = role === "ceo" || role === "manager";
    const profiles = await load(sb, "profiles", "id, seq, full_name, email, role, account_status");
    const pid = new Map(profiles.map((p) => [p.id, Number(p.seq)]));
    const idOf = (uuid) => uuid ? pid.get(uuid) ?? 0 : 0;
    const activeEmployees = profiles.filter((p) => p.role === "employee" && p.account_status === "active");
    const team = isLead ? activeEmployees.slice(0, 100).map((p) => ({ id: Number(p.seq), name: p.full_name, email: p.email, appRole: p.role, accountStatus: p.account_status })) : [];
    const employeeUuids = isLead ? activeEmployees.map((p) => p.id) : [ctx.profileId];
    const [attendanceRows, taskRows, reportRows, leaveRows, announcementRows, policy, attachmentRows] = await Promise.all([
      employeeUuids.length ? load(sb, "attendance", "*", (q) => q.in("employee_id", employeeUuids).order("work_date", { ascending: false }).limit(120)) : Promise.resolve([]),
      load(sb, "tasks", "*", (q) => q.order("created_at", { ascending: false }).limit(isLead ? 150 : 100)),
      employeeUuids.length ? load(sb, "daily_reports", "*", (q) => q.in("employee_id", employeeUuids).order("report_date", { ascending: false }).limit(120)) : Promise.resolve([]),
      load(sb, "leave_requests", "*", (q) => q.order("created_at", { ascending: false }).limit(isLead ? 100 : 50)),
      load(sb, "announcements", "*", (q) => q.order("created_at", { ascending: false }).limit(50)),
      policyFor(sb),
      load(sb, "task_attachments", "*", (q) => q.order("created_at", { ascending: false }).limit(150))
    ]);
    const taskSeq = new Map(taskRows.map((t2) => [t2.id, Number(t2.seq)]));
    const visibleAttachments = attachmentRows.filter((a) => taskSeq.has(a.task_id));
    const signed = /* @__PURE__ */ new Map();
    if (visibleAttachments.length) {
      const { data } = await sb.storage.from(BUCKET).createSignedUrls(visibleAttachments.map((a) => a.storage_path), 3600);
      for (const item of data ?? []) if (item.path && item.signedUrl) signed.set(item.path, item.signedUrl);
    }
    const attendanceOut = attendanceRows.map((a) => ({
      id: Number(a.seq),
      userId: idOf(a.employee_id),
      workDate: a.work_date,
      status: a.attendance_status,
      checkInAt: d(a.check_in_at),
      checkOutAt: d(a.check_out_at),
      lateExplanation: a.late_explanation ?? null,
      checkoutStatus: a.checkout_status,
      createdAt: d(a.created_at),
      updatedAt: d(a.updated_at)
    }));
    const tasksOut = taskRows.map((t2) => ({
      id: Number(t2.seq),
      title: t2.title,
      instructions: t2.instructions ?? t2.description ?? "",
      assignedTo: idOf(t2.assigned_to),
      priority: t2.priority,
      status: taskStatusOut(t2.status),
      assignmentDate: t2.assignment_date,
      startDate: t2.start_date ?? null,
      deadlineAt: d(t2.deadline),
      expectedResult: t2.expected_result ?? null,
      acceptanceCriteria: t2.acceptance_criteria ?? null,
      referencesText: t2.reference_links ?? null,
      attachmentsText: null,
      acknowledgedAt: d(t2.acknowledged_at),
      completionNotes: t2.completion_notes ?? null,
      reviewNote: t2.review_note ?? null,
      createdBy: idOf(t2.created_by),
      createdAt: d(t2.created_at),
      updatedAt: d(t2.updated_at)
    }));
    const reportsOut = reportRows.map((r) => ({
      id: Number(r.seq),
      userId: idOf(r.employee_id),
      workDate: r.report_date,
      dailyPlan: r.daily_plan ?? "",
      completed: r.completed_work ?? "",
      currentWork: r.current_work ?? "",
      unfinished: r.unfinished_work ?? "",
      unfinishedReason: r.unfinished_reason ?? "",
      problems: r.problems ?? "",
      nextWork: r.next_work ?? "",
      evidence: r.evidence ?? null,
      createdAt: d(r.submitted_at),
      updatedAt: d(r.submitted_at)
    }));
    const leaveOut = leaveRows.map((l) => ({
      id: Number(l.seq),
      userId: idOf(l.employee_id),
      startDate: l.start_date,
      endDate: l.end_date,
      reason: l.reason ?? null,
      handover: l.handover ?? null,
      status: l.approval_status,
      decisionNote: l.decision_note ?? null,
      decidedBy: idOf(l.reviewed_by) || null,
      createdAt: d(l.created_at),
      updatedAt: d(l.updated_at)
    }));
    const announcementsOut = announcementRows.map((a) => ({
      id: Number(a.seq),
      title: a.title,
      body: a.content,
      kind: a.kind,
      createdBy: idOf(a.created_by),
      createdAt: d(a.created_at)
    }));
    const filesOut = visibleAttachments.map((a) => ({
      id: Number(a.seq),
      taskId: taskSeq.get(a.task_id) ?? 0,
      uploadedBy: idOf(a.uploader_id),
      fileName: a.file_name,
      contentType: a.content_type,
      storageKey: a.storage_path,
      stableUrl: signed.get(a.storage_path) ?? "",
      createdAt: d(a.created_at)
    }));
    let activity = [];
    let invited = [];
    if (role === "ceo") {
      const [auditRows, inviteRows] = await Promise.all([
        load(sb, "audit_logs", "*", (q) => q.order("event_timestamp", { ascending: false }).limit(100)),
        load(sb, "team_invitations", "*", (q) => q.order("created_at", { ascending: false }).limit(100))
      ]);
      const nameOf = new Map(profiles.map((p) => [p.id, p.full_name || p.email || "NexoraOS user"]));
      activity = auditRows.map((a) => ({
        id: Number(a.seq),
        actorId: idOf(a.actor_id),
        actorName: nameOf.get(a.actor_id) ?? "NexoraOS user",
        action: a.action,
        entityType: a.target_type,
        entityId: null,
        details: a.metadata && Object.keys(a.metadata).length ? JSON.stringify(a.metadata) : null,
        createdAt: d(a.event_timestamp)
      }));
      const statusByProfile = new Map(profiles.map((p) => [p.id, p.account_status]));
      invited = inviteRows.map((i) => {
        let status = i.status === "revoked" ? "removed" : "invited";
        if (i.status === "accepted" && i.accepted_user_id) {
          const s = accountStatusOut(statusByProfile.get(i.accepted_user_id) ?? "active");
          status = s === "active" ? "active" : s === "suspended" ? "suspended" : "invited";
        }
        return { id: Number(i.seq), email: i.email, fullName: i.full_name, appRole: i.invited_role, status, userId: idOf(i.accepted_user_id) || null, createdBy: idOf(i.created_by), createdAt: d(i.created_at), updatedAt: d(i.updated_at) };
      });
    }
    const today = todayDhaka();
    const todayAttendance = attendanceOut.filter((a) => a.workDate === today);
    return {
      me: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email, role },
      team,
      invited,
      attendance: attendanceOut,
      tasks: tasksOut,
      reports: reportsOut,
      leave: leaveOut,
      announcements: announcementsOut,
      files: filesOut,
      activity,
      policy,
      today,
      summary: {
        totalEmployees: team.length,
        checkedIn: todayAttendance.filter((a) => a.status === "checked_in" || a.status === "late").length,
        late: todayAttendance.filter((a) => a.status === "late").length,
        checkedOut: todayAttendance.filter((a) => a.status === "checked_out").length,
        reports: reportsOut.filter((r) => r.workDate === today).length,
        assignedToday: tasksOut.filter((t2) => t2.assignmentDate === today).length,
        inProgress: tasksOut.filter((t2) => t2.status === "in_progress").length,
        completed: tasksOut.filter((t2) => t2.status === "approved").length,
        awaiting: tasksOut.filter((t2) => t2.status === "submitted").length,
        blocked: tasksOut.filter((t2) => t2.status === "blocked").length,
        overdue: tasksOut.filter((t2) => t2.deadlineAt && t2.deadlineAt.getTime() < Date.now() && t2.status !== "approved").length,
        onLeave: leaveOut.filter((l) => l.status === "approved" && l.startDate <= today && l.endDate >= today).length
      }
    };
  }),
  checkIn: activeProcedure.input(z2.object({ explanation: z2.string().max(2e3).optional() })).mutation(async ({ ctx, input }) => {
    const res = await rpc(client(ctx), "team_check_in", { p_late_explanation: input.explanation?.trim() || null });
    return { status: res.status, at: new Date(res.at) };
  }),
  checkOut: activeProcedure.mutation(async ({ ctx }) => {
    const res = await rpc(client(ctx), "team_check_out");
    return { at: new Date(res.at) };
  }),
  createTask: managerProcedure.input(z2.object({ title: z2.string().min(2).max(240), instructions: z2.string().min(2).max(8e3), assignedTo: z2.number().int().positive(), priority: z2.enum(["low", "normal", "high", "urgent"]), startDate: z2.string().optional(), deadlineAt: z2.string().optional(), expectedResult: z2.string().max(3e3).optional(), acceptanceCriteria: z2.string().max(3e3).optional(), referencesText: z2.string().max(3e3).optional() })).mutation(async ({ ctx, input }) => {
    const sb = client(ctx);
    const assignee = await uuidOf(sb, "profiles", input.assignedTo);
    const deadline = input.deadlineAt ? new Date(input.deadlineAt) : null;
    if (deadline && Number.isNaN(deadline.getTime())) throw new TRPCError3({ code: "BAD_REQUEST", message: "Invalid deadline." });
    const taskUuid = await rpc(sb, "team_create_task", {
      p_title: input.title,
      p_description: input.instructions,
      p_assigned_to: assignee,
      p_priority: input.priority,
      p_start_date: input.startDate || null,
      p_deadline: deadline ? deadline.toISOString() : null,
      p_expected_result: input.expectedResult || null,
      p_acceptance_criteria: input.acceptanceCriteria || null,
      p_reference_links: input.referencesText || null
    });
    return { id: await seqOf(sb, "tasks", taskUuid) };
  }),
  acknowledgeTask: activeProcedure.input(z2.object({ id: z2.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const sb = client(ctx);
    const task = await uuidOf(sb, "tasks", input.id);
    const { data } = await sb.from("tasks").select("acknowledged_at").eq("id", task).maybeSingle();
    if (data?.acknowledged_at) return { ok: true };
    await rpc(sb, "team_acknowledge_task", { task_uuid: task });
    return { ok: true };
  }),
  updateTaskStatus: activeProcedure.input(z2.object({ id: z2.number().int().positive(), status: z2.enum(["in_progress", "blocked"]), note: z2.string().max(2e3).optional() })).mutation(async ({ ctx, input }) => {
    const sb = client(ctx);
    await rpc(sb, "team_update_task", { task_uuid: await uuidOf(sb, "tasks", input.id), new_status: input.status, note: input.note ?? null });
    return { ok: true };
  }),
  uploadTaskFile: activeProcedure.input(z2.object({ taskId: z2.number().int().positive(), fileName: z2.string().min(1).max(240), contentType: z2.enum(["application/pdf", "image/png", "image/jpeg", "text/plain", "text/csv"]), base64: z2.string().min(1).max(71e5) })).mutation(async ({ ctx, input }) => {
    const sb = client(ctx);
    const task = await uuidOf(sb, "tasks", input.taskId);
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-150) || "attachment";
    const bytes = Buffer.from(input.base64, "base64");
    if (bytes.length > 5 * 1024 * 1024 || bytes.length === 0) throw new TRPCError3({ code: "PAYLOAD_TOO_LARGE", message: "Files must be between 1 byte and 5 MB." });
    const path2 = `${ctx.profileId}/${task}/${Date.now()}-${safeName}`;
    const up = await sb.storage.from(BUCKET).upload(path2, bytes, { contentType: input.contentType, upsert: false });
    if (up.error) throw new TRPCError3({ code: "FORBIDDEN", message: up.error.message || "Upload was not permitted." });
    try {
      await rpc(sb, "team_register_task_attachment", { p_task_id: task, p_file_name: input.fileName, p_content_type: input.contentType, p_storage_path: path2 });
    } catch (error) {
      await sb.storage.from(BUCKET).remove([path2]);
      throw error;
    }
    const { data } = await sb.storage.from(BUCKET).createSignedUrl(path2, 3600);
    return { ok: true, url: data?.signedUrl ?? "" };
  }),
  submitTask: activeProcedure.input(z2.object({ id: z2.number().int().positive(), notes: z2.string().min(1).max(4e3), evidence: z2.string().max(4e3).optional() })).mutation(async ({ ctx, input }) => {
    const sb = client(ctx);
    await rpc(sb, "team_submit_task", { task_uuid: await uuidOf(sb, "tasks", input.id), notes: input.notes, evidence: input.evidence || null });
    return { ok: true };
  }),
  reviewTask: managerProcedure.input(z2.object({ id: z2.number().int().positive(), decision: z2.enum(["approved", "needs_changes"]), note: z2.string().min(1).max(3e3) })).mutation(async ({ ctx, input }) => {
    const sb = client(ctx);
    await rpc(sb, "team_review_task", { task_uuid: await uuidOf(sb, "tasks", input.id), decision: input.decision === "approved" ? "approved" : "changes_requested", note: input.note });
    return { ok: true };
  }),
  saveDailyReport: activeProcedure.input(z2.object({ dailyPlan: z2.string().min(1).max(5e3), completed: z2.string().min(1).max(5e3), currentWork: z2.string().min(1).max(5e3), unfinished: z2.string().min(1).max(5e3), unfinishedReason: z2.string().min(1).max(5e3), problems: z2.string().min(1).max(5e3), nextWork: z2.string().min(1).max(5e3), evidence: z2.string().max(4e3).optional() })).mutation(async ({ ctx, input }) => {
    await rpc(client(ctx), "team_save_daily_report", {
      p_report_date: todayDhaka(),
      p_daily_plan: input.dailyPlan,
      p_completed_work: input.completed,
      p_current_work: input.currentWork,
      p_unfinished_work: input.unfinished,
      p_unfinished_reason: input.unfinishedReason,
      p_problems: input.problems,
      p_next_work: input.nextWork,
      p_evidence: input.evidence ?? null
    });
    return { ok: true };
  }),
  requestLeave: activeProcedure.input(z2.object({ startDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/), endDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: z2.string().max(3e3).optional(), handover: z2.string().max(3e3).optional() })).mutation(async ({ ctx, input }) => {
    if (input.endDate < input.startDate) throw new TRPCError3({ code: "BAD_REQUEST", message: "End date must be on or after start date." });
    await rpc(client(ctx), "team_request_leave", { p_type: "general", p_start: input.startDate, p_end: input.endDate, p_reason: input.reason || null, p_handover: input.handover || null });
    return { ok: true };
  }),
  decideLeave: managerProcedure.input(z2.object({ id: z2.number().int().positive(), decision: z2.enum(["approved", "rejected", "escalated"]), note: z2.string().min(1).max(3e3) })).mutation(async ({ ctx, input }) => {
    const sb = client(ctx);
    await rpc(sb, "team_decide_leave", { request_uuid: await uuidOf(sb, "leave_requests", input.id), decision: input.decision, note: input.note });
    return { ok: true };
  }),
  postAnnouncement: managerProcedure.input(z2.object({ title: z2.string().min(2).max(240), body: z2.string().min(2).max(6e3), kind: z2.enum(["company", "task_update", "deadline", "notice"]) })).mutation(async ({ ctx, input }) => {
    await rpc(client(ctx), "team_post_announcement", { p_title: input.title, p_content: input.body, p_kind: input.kind });
    return { ok: true };
  }),
  createTeamAccount: ceoSensitiveProcedure.input(z2.object({ email: z2.string().email().max(320), fullName: z2.string().min(1).max(160), appRole: z2.enum(["manager", "employee"]) })).mutation(async ({ ctx, input }) => {
    const sb = client(ctx);
    const email = input.email.trim().toLowerCase();
    if (ctx.user.email?.toLowerCase() === email) throw new TRPCError3({ code: "BAD_REQUEST", message: "CEO identity cannot be provisioned as staff." });
    const { data: existing } = await sb.from("team_invitations").select("id").eq("email", email).in("status", ["pending", "accepted"]).limit(1);
    if (existing && existing.length) throw new TRPCError3({ code: "CONFLICT", message: "This email already has a team account." });
    await rpc(sb, "team_create_invitation", { p_email: email, p_full_name: input.fullName, p_role: input.appRole });
    return { ok: true };
  }),
  setTeamStatus: ceoSensitiveProcedure.input(z2.object({ id: z2.number().int().positive(), status: z2.enum(["active", "suspended", "removed"]) })).mutation(async ({ ctx, input }) => {
    const sb = client(ctx);
    const { data } = await sb.from("team_invitations").select("id, status, accepted_user_id").eq("seq", input.id).maybeSingle();
    const inv = data;
    if (!inv) throw new TRPCError3({ code: "NOT_FOUND" });
    if (inv.accepted_user_id) {
      await rpc(sb, "team_set_team_status", { p_profile_id: inv.accepted_user_id, p_account_status: input.status === "removed" ? "deactivated" : input.status });
    } else if (input.status === "removed") {
      await rpc(sb, "team_revoke_invitation", { p_invitation_id: inv.id });
    } else {
      throw new TRPCError3({ code: "PRECONDITION_FAILED", message: "This person has not signed in yet. Only removal applies until they do." });
    }
    return { ok: true };
  }),
  updatePolicy: ceoSensitiveProcedure.input(z2.object({ checkInOpen: z2.string().regex(/^\d{2}:\d{2}$/), checkInClose: z2.string().regex(/^\d{2}:\d{2}$/), workStart: z2.string().regex(/^\d{2}:\d{2}$/), workEnd: z2.string().regex(/^\d{2}:\d{2}$/), fridayEnd: z2.string().regex(/^\d{2}:\d{2}$/), weeklyHoliday: z2.literal("Sunday"), annualLeaveDays: z2.literal(20), legalReviewComplete: z2.boolean(), activated: z2.boolean(), legalReviewNote: z2.string().max(3e3) })).mutation(async ({ ctx, input }) => {
    const toMinutes = (v) => {
      const [h, m] = v.split(":").map(Number);
      return h * 60 + m;
    };
    if (toMinutes(input.checkInClose) <= toMinutes(input.checkInOpen) || toMinutes(input.workEnd) <= toMinutes(input.workStart)) throw new TRPCError3({ code: "BAD_REQUEST", message: "Schedule times are invalid." });
    if (input.activated && (!input.legalReviewComplete || input.legalReviewNote.trim().length < 20)) throw new TRPCError3({ code: "PRECONDITION_FAILED", message: "Record the completed Bangladesh-law review and its reference before activating attendance." });
    if (input.legalReviewComplete && input.legalReviewNote.trim().length < 20) throw new TRPCError3({ code: "BAD_REQUEST", message: "Enter a review date or reference and confirmation (at least 20 characters)." });
    await rpc(client(ctx), "team_update_settings", { p_value: { ...input, timezone: "Asia/Dhaka" } });
    return { ok: true };
  })
});

// server/routers.ts
var appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query((opts) => opts.ctx.user),
    security: publicProcedure.query(({ ctx }) => ({
      reverifyRequired: Boolean(ctx.user?.appRole === "ceo" && (!ctx.user.sessionIssuedAt || Date.now() - ctx.user.sessionIssuedAt.getTime() > 10 * 60 * 1e3))
    })),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true };
    })
  }),
  ops: opsRouter
});

// server/_core/supabaseAuth.ts
import { createClient } from "@supabase/supabase-js";
function bearerToken(req) {
  const value = req.headers.authorization;
  return typeof value === "string" && value.startsWith("Bearer ") ? value.slice(7).trim() : "";
}
async function authenticateSupabaseRequest(req) {
  const token = bearerToken(req);
  if (!token || !ENV.supabaseUrl || !ENV.supabasePublishableKey) return null;
  const supabase = createClient(ENV.supabaseUrl, ENV.supabasePublishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } }
  });
  const { data: { user }, error: userError } = await supabase.auth.getUser(token);
  if (userError || !user) return null;
  const { data: profile, error: profileError } = await supabase.from("profiles").select("id, seq, full_name, email, role, account_status").eq("id", user.id).maybeSingle();
  if (profileError || !profile) return null;
  return { user, profile, token, client: supabase };
}

// server/_core/context.ts
async function createContext(opts) {
  let user = null;
  let sb = null;
  let profileId = null;
  try {
    const supabase = await authenticateSupabaseRequest(opts.req);
    if (supabase) {
      user = {
        id: Number(supabase.profile.seq),
        openId: supabase.profile.id,
        name: supabase.profile.full_name,
        email: supabase.profile.email ?? supabase.user.email ?? null,
        loginMethod: "supabase",
        role: supabase.profile.role === "ceo" ? "admin" : "user",
        appRole: supabase.profile.role,
        accountStatus: supabase.profile.account_status === "deactivated" ? "suspended" : supabase.profile.account_status,
        createdAt: new Date(supabase.user.created_at),
        updatedAt: /* @__PURE__ */ new Date(),
        lastSignedIn: /* @__PURE__ */ new Date(),
        sessionIssuedAt: /* @__PURE__ */ new Date()
      };
      sb = supabase.client;
      profileId = supabase.profile.id;
    }
  } catch (error) {
    user = null;
  }
  return {
    req: opts.req,
    res: opts.res,
    user,
    sb,
    profileId
  };
}

// server/_core/static.ts
import express from "express";
import fs from "fs";
import path from "path";
function serveStatic(app) {
  const distPath = path.resolve(process.cwd(), "dist", "public");
  if (!fs.existsSync(distPath)) {
    console.error(`Could not find the build directory: ${distPath}, make sure to build the client first`);
  }
  app.use(express.static(distPath));
  app.get("/404", (_req, res) => {
    res.status(404).sendFile(path.resolve(distPath, "index.html"));
  });
  app.use("*", (_req, res) => {
    res.sendFile(path.resolve(distPath, "index.html"));
  });
}

// server/_core/app.ts
async function createApp(server) {
  const app = express2();
  app.use(express2.json({ limit: "50mb" }));
  app.use(express2.urlencoded({ limit: "50mb", extended: true }));
  app.get("/api/health", (_req, res) => res.json({ status: "ok" }));
  app.get("/api/platform/config.js", (_req, res) => {
    res.set("Cache-Control", "no-store").type("application/javascript").send(publicPlatformScript());
  });
  registerOAuthRoutes(app);
  app.use(
    "/api/trpc",
    createExpressMiddleware({
      router: appRouter,
      createContext
    })
  );
  if (process.env.NODE_ENV === "development") {
    if (!server) throw new Error("A development HTTP server is required for Vite middleware");
    const { setupVite } = await import("./vite");
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }
  return app;
}

// api/_src/index.ts
var appPromise;
function publicPlatformScript2() {
  const config = {
    projectId: process.env.MANUS_PROJECT_ID ?? "",
    oauthPortalUrl: process.env.MANUS_OAUTH_PORTAL_URL ?? "",
    apiUrl: process.env.MANUS_API_URL ?? "",
    apiBrowserKey: process.env.MANUS_API_BROWSER_KEY ?? "",
    supabaseUrl: process.env.SUPABASE_URL ?? "",
    supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? ""
  };
  const json = JSON.stringify(config).replaceAll("<", "\\u003c");
  return `window.__MANUS_CONFIG__=${json};`;
}
async function handler(req, res) {
  const pathname = (req.url ?? "").split("?", 1)[0];
  if (pathname === "/api/health") {
    return res.status(200).json({ status: "ok" });
  }
  if (pathname === "/api/platform/config.js") {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    return res.end(publicPlatformScript2());
  }
  try {
    appPromise ??= createApp().then((app2) => app2);
    const app = await appPromise;
    return app(req, res, () => void 0);
  } catch (error) {
    console.error("API initialization failed:", error);
    return res.status(500).json({ error: "API initialization failed" });
  }
}
export {
  handler as default
};
