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
  constructor(client) {
    this.client = client;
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
  constructor(client = createOAuthHttpClient()) {
    this.client = client;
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
import { and as and2, desc, eq as eq2, inArray } from "drizzle-orm";
import { TRPCError as TRPCError3 } from "@trpc/server";

// server/storage.ts
function getForgeConfig() {
  const forgeUrl = ENV.forgeApiUrl;
  const forgeKey = ENV.forgeApiKey;
  if (!forgeUrl || !forgeKey) {
    throw new Error(
      "Storage config missing: set MANUS_API_URL and MANUS_API_KEY"
    );
  }
  return { forgeUrl: forgeUrl.replace(/\/+$/, ""), forgeKey };
}
function normalizeKey(relKey) {
  return relKey.replace(/^\/+/, "");
}
function appendHashSuffix(relKey) {
  const hash = crypto.randomUUID().replace(/-/g, "").slice(0, 8);
  const lastDot = relKey.lastIndexOf(".");
  if (lastDot === -1) return `${relKey}_${hash}`;
  return `${relKey.slice(0, lastDot)}_${hash}${relKey.slice(lastDot)}`;
}
async function storagePut(relKey, data, contentType = "application/octet-stream") {
  const { forgeUrl, forgeKey } = getForgeConfig();
  const key = appendHashSuffix(normalizeKey(relKey));
  const presignUrl = new URL("v1/storage/presign/put", forgeUrl + "/");
  presignUrl.searchParams.set("path", key);
  const presignResp = await fetch(presignUrl, {
    headers: { Authorization: `Bearer ${forgeKey}` }
  });
  if (!presignResp.ok) {
    const msg = await presignResp.text().catch(() => presignResp.statusText);
    throw new Error(`Storage presign failed (${presignResp.status}): ${msg}`);
  }
  const { url: s3Url } = await presignResp.json();
  if (!s3Url) throw new Error("Forge returned empty presign URL");
  const blob = typeof data === "string" ? new Blob([data], { type: contentType }) : new Blob([data], { type: contentType });
  const uploadResp = await fetch(s3Url, {
    method: "PUT",
    headers: { "Content-Type": contentType },
    body: blob
  });
  if (!uploadResp.ok) {
    throw new Error(`Storage upload to S3 failed (${uploadResp.status})`);
  }
  return { key, url: `/manus-storage/${key}` };
}

// server/ops.ts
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
var dhakaParts = (date = /* @__PURE__ */ new Date()) => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  return Object.fromEntries(parts.map((p) => [p.type, p.value]));
};
var toMinutes = (value) => {
  const [h, m] = value.split(":").map(Number);
  return h * 60 + m;
};
var policyFor = async (db) => {
  const row = (await db.select().from(systemSettings).where(eq2(systemSettings.key, "operations")).limit(1))[0];
  if (!row) return defaultPolicy;
  try {
    return { ...defaultPolicy, ...JSON.parse(row.value) };
  } catch {
    return defaultPolicy;
  }
};
var audit = async (db, actor, action, entityType, entityId, details) => {
  await db.insert(auditEvents).values({ actorId: actor.id, actorName: actor.name || "NexoraOS user", action, entityType, entityId: entityId ?? null, details: details ?? null });
};
var database = async () => {
  const db = await getDb();
  if (!db) throw new TRPCError3({ code: "INTERNAL_SERVER_ERROR", message: "Database connection is not available." });
  return db;
};
var opsRouter = router({
  workspace: activeProcedure.query(async ({ ctx }) => {
    const db = await database();
    const role = ctx.user.appRole;
    const isLead = role === "ceo" || role === "manager";
    const visibleUsers = isLead ? await db.select({ id: users.id, name: users.name, email: users.email, appRole: users.appRole, accountStatus: users.accountStatus }).from(users).where(and2(eq2(users.appRole, "employee"), eq2(users.accountStatus, "active"))).limit(100) : [];
    const ids = isLead ? visibleUsers.map((u) => u.id) : [ctx.user.id];
    const [attendanceRows, taskRows, reportRows, leaveRows, announcementRows, policy] = await Promise.all([
      ids.length ? db.select().from(attendance).where(inArray(attendance.userId, ids)).orderBy(desc(attendance.workDate)).limit(120) : Promise.resolve([]),
      isLead ? db.select().from(tasks).orderBy(desc(tasks.createdAt)).limit(150) : db.select().from(tasks).where(eq2(tasks.assignedTo, ctx.user.id)).orderBy(desc(tasks.createdAt)).limit(100),
      ids.length ? db.select().from(dailyReports).where(inArray(dailyReports.userId, ids)).orderBy(desc(dailyReports.workDate)).limit(120) : Promise.resolve([]),
      isLead ? db.select().from(leaveRequests).orderBy(desc(leaveRequests.createdAt)).limit(100) : db.select().from(leaveRequests).where(eq2(leaveRequests.userId, ctx.user.id)).orderBy(desc(leaveRequests.createdAt)).limit(50),
      db.select().from(announcements).orderBy(desc(announcements.createdAt)).limit(50),
      policyFor(db)
    ]);
    const files = taskRows.length ? await db.select().from(taskFiles).where(inArray(taskFiles.taskId, taskRows.map((t2) => t2.id))).orderBy(desc(taskFiles.createdAt)).limit(150) : [];
    const today = todayDhaka();
    const todayAttendance = ids.map((id) => attendanceRows.find((a) => a.userId === id && a.workDate === today)).filter(Boolean);
    const todayReports = reportRows.filter((r) => r.workDate === today);
    const auditRows = role === "ceo" ? await db.select().from(auditEvents).orderBy(desc(auditEvents.createdAt)).limit(100) : [];
    const invited = role === "ceo" ? await db.select().from(teamAccounts).orderBy(desc(teamAccounts.createdAt)).limit(100) : [];
    return {
      me: { id: ctx.user.id, name: ctx.user.name, email: ctx.user.email, role },
      team: visibleUsers,
      invited,
      attendance: attendanceRows,
      tasks: taskRows,
      reports: reportRows,
      leave: leaveRows,
      announcements: announcementRows,
      files,
      activity: auditRows,
      policy,
      today,
      summary: {
        totalEmployees: visibleUsers.length,
        checkedIn: todayAttendance.filter((a) => a?.status === "checked_in" || a?.status === "late").length,
        late: todayAttendance.filter((a) => a?.status === "late").length,
        checkedOut: todayAttendance.filter((a) => a?.status === "checked_out").length,
        reports: todayReports.length,
        assignedToday: taskRows.filter((t2) => t2.assignmentDate === today).length,
        inProgress: taskRows.filter((t2) => t2.status === "in_progress").length,
        completed: taskRows.filter((t2) => t2.status === "approved").length,
        awaiting: taskRows.filter((t2) => t2.status === "submitted").length,
        blocked: taskRows.filter((t2) => t2.status === "blocked").length,
        overdue: taskRows.filter((t2) => t2.deadlineAt && new Date(t2.deadlineAt).getTime() < Date.now() && t2.status !== "approved").length,
        onLeave: leaveRows.filter((l) => l.status === "approved" && l.startDate <= today && l.endDate >= today).length
      }
    };
  }),
  checkIn: activeProcedure.input(z2.object({ explanation: z2.string().max(2e3).optional() })).mutation(async ({ ctx, input }) => {
    const db = await database();
    const policy = await policyFor(db);
    const now = /* @__PURE__ */ new Date();
    const parts = dhakaParts(now);
    if (!policy.activated || !policy.legalReviewComplete) throw new TRPCError3({ code: "PRECONDITION_FAILED", message: "Attendance is unavailable until the proposed schedule has been reviewed under applicable Bangladesh law and activated by the CEO." });
    if (parts.weekday === "Sun") throw new TRPCError3({ code: "PRECONDITION_FAILED", message: "Sunday is configured as a weekly holiday." });
    const minutes = Number(parts.hour) * 60 + Number(parts.minute);
    if (minutes < toMinutes(policy.checkInOpen)) throw new TRPCError3({ code: "PRECONDITION_FAILED", message: `Check-in opens at ${policy.checkInOpen} Dhaka time.` });
    const late = minutes > toMinutes(policy.checkInClose);
    if (late && !input.explanation?.trim()) throw new TRPCError3({ code: "BAD_REQUEST", message: "Please provide an explanation for this late check-in." });
    const workDate = todayDhaka(now);
    const existing = (await db.select().from(attendance).where(and2(eq2(attendance.userId, ctx.user.id), eq2(attendance.workDate, workDate))).limit(1))[0];
    if (existing?.checkInAt) throw new TRPCError3({ code: "CONFLICT", message: "A check-in has already been recorded for today." });
    if (existing) await db.update(attendance).set({ status: late ? "late" : "checked_in", checkInAt: now, lateExplanation: input.explanation ?? null }).where(eq2(attendance.id, existing.id));
    else await db.insert(attendance).values({ userId: ctx.user.id, workDate, status: late ? "late" : "checked_in", checkInAt: now, lateExplanation: input.explanation ?? null });
    await audit(db, ctx.user, late ? "Late check-in" : "Check-in", "attendance", existing?.id, input.explanation);
    return { status: late ? "late" : "checked_in", at: now };
  }),
  checkOut: activeProcedure.mutation(async ({ ctx }) => {
    const db = await database();
    const today = todayDhaka();
    const row = (await db.select().from(attendance).where(and2(eq2(attendance.userId, ctx.user.id), eq2(attendance.workDate, today))).limit(1))[0];
    if (!row?.checkInAt) throw new TRPCError3({ code: "PRECONDITION_FAILED", message: "Check in before checking out." });
    if (row.checkOutAt) throw new TRPCError3({ code: "CONFLICT", message: "A check-out has already been recorded." });
    const now = /* @__PURE__ */ new Date();
    await db.update(attendance).set({ status: "checked_out", checkOutAt: now }).where(eq2(attendance.id, row.id));
    await audit(db, ctx.user, "Check-out", "attendance", row.id);
    return { at: now };
  }),
  createTask: managerProcedure.input(z2.object({ title: z2.string().min(2).max(240), instructions: z2.string().min(2).max(8e3), assignedTo: z2.number().int().positive(), priority: z2.enum(["low", "normal", "high", "urgent"]), startDate: z2.string().optional(), deadlineAt: z2.string().optional(), expectedResult: z2.string().max(3e3).optional(), acceptanceCriteria: z2.string().max(3e3).optional(), referencesText: z2.string().max(3e3).optional() })).mutation(async ({ ctx, input }) => {
    const db = await database();
    const assignee = (await db.select({ id: users.id, appRole: users.appRole, accountStatus: users.accountStatus }).from(users).where(eq2(users.id, input.assignedTo)).limit(1))[0];
    if (!assignee || assignee.appRole !== "employee" || assignee.accountStatus !== "active") throw new TRPCError3({ code: "BAD_REQUEST", message: "Choose an active employee." });
    const deadline = input.deadlineAt ? new Date(input.deadlineAt) : null;
    if (deadline && Number.isNaN(deadline.getTime())) throw new TRPCError3({ code: "BAD_REQUEST", message: "Invalid deadline." });
    const [created] = await db.insert(tasks).values({ title: input.title, instructions: input.instructions, assignedTo: input.assignedTo, priority: input.priority, assignmentDate: todayDhaka(), startDate: input.startDate || null, deadlineAt: deadline, expectedResult: input.expectedResult || null, acceptanceCriteria: input.acceptanceCriteria || null, referencesText: input.referencesText || null, createdBy: ctx.user.id });
    const id = Number(created.insertId);
    await audit(db, ctx.user, "Task assigned", "task", id, input.title);
    return { id };
  }),
  acknowledgeTask: activeProcedure.input(z2.object({ id: z2.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await database();
    const task = (await db.select().from(tasks).where(eq2(tasks.id, input.id)).limit(1))[0];
    if (!task || task.assignedTo !== ctx.user.id) throw new TRPCError3({ code: "NOT_FOUND" });
    if (task.acknowledgedAt) return { ok: true };
    await db.update(tasks).set({ acknowledgedAt: /* @__PURE__ */ new Date(), status: "in_progress" }).where(eq2(tasks.id, task.id));
    await audit(db, ctx.user, "Task acknowledged", "task", task.id, "Receipt acknowledged; not a signature or completion.");
    return { ok: true };
  }),
  updateTaskStatus: activeProcedure.input(z2.object({ id: z2.number().int().positive(), status: z2.enum(["in_progress", "blocked"]), note: z2.string().max(2e3).optional() })).mutation(async ({ ctx, input }) => {
    const db = await database();
    const task = (await db.select().from(tasks).where(eq2(tasks.id, input.id)).limit(1))[0];
    if (!task || task.assignedTo !== ctx.user.id) throw new TRPCError3({ code: "NOT_FOUND" });
    if (!["in_progress", "blocked"].includes(task.status)) throw new TRPCError3({ code: "PRECONDITION_FAILED", message: "Only acknowledged work can be updated." });
    await db.update(tasks).set({ status: input.status, completionNotes: input.note ?? task.completionNotes }).where(eq2(tasks.id, task.id));
    await audit(db, ctx.user, input.status === "blocked" ? "Task blocked" : "Task progress updated", "task", task.id, input.note);
    return { ok: true };
  }),
  uploadTaskFile: activeProcedure.input(z2.object({ taskId: z2.number().int().positive(), fileName: z2.string().min(1).max(240), contentType: z2.enum(["application/pdf", "image/png", "image/jpeg", "text/plain", "text/csv"]), base64: z2.string().min(1).max(71e5) })).mutation(async ({ ctx, input }) => {
    const db = await database();
    const task = (await db.select().from(tasks).where(eq2(tasks.id, input.taskId)).limit(1))[0];
    if (!task || task.assignedTo !== ctx.user.id) throw new TRPCError3({ code: "NOT_FOUND" });
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-180) || "attachment";
    const bytes = Buffer.from(input.base64, "base64");
    if (bytes.length > 5 * 1024 * 1024 || bytes.length === 0) throw new TRPCError3({ code: "PAYLOAD_TOO_LARGE", message: "Files must be between 1 byte and 5 MB." });
    const saved = await storagePut(`nexora/tasks/${task.id}/${safeName}`, bytes, input.contentType);
    const [file] = await db.insert(taskFiles).values({ taskId: task.id, uploadedBy: ctx.user.id, fileName: input.fileName, contentType: input.contentType, storageKey: saved.key, stableUrl: saved.url });
    await audit(db, ctx.user, "Task evidence uploaded", "task_file", Number(file.insertId), input.fileName);
    return { ok: true, url: saved.url };
  }),
  submitTask: activeProcedure.input(z2.object({ id: z2.number().int().positive(), notes: z2.string().min(1).max(4e3), evidence: z2.string().max(4e3).optional() })).mutation(async ({ ctx, input }) => {
    const db = await database();
    const task = (await db.select().from(tasks).where(eq2(tasks.id, input.id)).limit(1))[0];
    if (!task || task.assignedTo !== ctx.user.id) throw new TRPCError3({ code: "NOT_FOUND" });
    if (!task.acknowledgedAt || !["in_progress", "blocked", "needs_changes"].includes(task.status)) throw new TRPCError3({ code: "PRECONDITION_FAILED", message: "Acknowledge the assignment and update its progress before submitting." });
    await db.update(tasks).set({ status: "submitted", completionNotes: input.notes, attachmentsText: input.evidence || task.attachmentsText }).where(eq2(tasks.id, task.id));
    await audit(db, ctx.user, "Work submitted", "task", task.id, input.notes);
    return { ok: true };
  }),
  reviewTask: managerProcedure.input(z2.object({ id: z2.number().int().positive(), decision: z2.enum(["approved", "needs_changes"]), note: z2.string().min(1).max(3e3) })).mutation(async ({ ctx, input }) => {
    const db = await database();
    const task = (await db.select().from(tasks).where(eq2(tasks.id, input.id)).limit(1))[0];
    if (!task || task.status !== "submitted") throw new TRPCError3({ code: "PRECONDITION_FAILED", message: "Only submitted work can be reviewed." });
    if (task.assignedTo === ctx.user.id) throw new TRPCError3({ code: "FORBIDDEN", message: "You cannot approve your own work." });
    await db.update(tasks).set({ status: input.decision, reviewNote: input.note }).where(eq2(tasks.id, task.id));
    await audit(db, ctx.user, input.decision === "approved" ? "Task approved" : "Changes requested", "task", task.id, input.note);
    return { ok: true };
  }),
  saveDailyReport: activeProcedure.input(z2.object({ dailyPlan: z2.string().min(1).max(5e3), completed: z2.string().min(1).max(5e3), currentWork: z2.string().min(1).max(5e3), unfinished: z2.string().min(1).max(5e3), unfinishedReason: z2.string().min(1).max(5e3), problems: z2.string().min(1).max(5e3), nextWork: z2.string().min(1).max(5e3), evidence: z2.string().max(4e3).optional() })).mutation(async ({ ctx, input }) => {
    const db = await database();
    const workDate = todayDhaka();
    const existing = (await db.select().from(dailyReports).where(and2(eq2(dailyReports.userId, ctx.user.id), eq2(dailyReports.workDate, workDate))).limit(1))[0];
    let reportId;
    if (existing) {
      await db.update(dailyReports).set(input).where(eq2(dailyReports.id, existing.id));
      reportId = existing.id;
    } else {
      const [created] = await db.insert(dailyReports).values({ userId: ctx.user.id, workDate, ...input });
      reportId = Number(created.insertId);
    }
    await audit(db, ctx.user, existing ? "Daily report updated" : "Daily report submitted", "daily_report", reportId);
    return { ok: true };
  }),
  requestLeave: activeProcedure.input(z2.object({ startDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/), endDate: z2.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: z2.string().max(3e3).optional(), handover: z2.string().max(3e3).optional() })).mutation(async ({ ctx, input }) => {
    if (input.endDate < input.startDate) throw new TRPCError3({ code: "BAD_REQUEST", message: "End date must be on or after start date." });
    const db = await database();
    const [created] = await db.insert(leaveRequests).values({ userId: ctx.user.id, startDate: input.startDate, endDate: input.endDate, reason: input.reason || null, handover: input.handover || null });
    await audit(db, ctx.user, "Leave requested", "leave", Number(created.insertId), `${input.startDate} \u2013 ${input.endDate}`);
    return { ok: true };
  }),
  decideLeave: managerProcedure.input(z2.object({ id: z2.number().int().positive(), decision: z2.enum(["approved", "rejected", "escalated"]), note: z2.string().min(1).max(3e3) })).mutation(async ({ ctx, input }) => {
    const db = await database();
    const row = (await db.select().from(leaveRequests).where(eq2(leaveRequests.id, input.id)).limit(1))[0];
    if (!row || row.status !== "pending") throw new TRPCError3({ code: "PRECONDITION_FAILED", message: "This request is no longer pending." });
    if (row.userId === ctx.user.id && ctx.user.appRole !== "ceo") throw new TRPCError3({ code: "FORBIDDEN", message: "Managers cannot decide their own leave request." });
    await db.update(leaveRequests).set({ status: input.decision, decisionNote: input.note, decidedBy: ctx.user.id }).where(eq2(leaveRequests.id, row.id));
    await audit(db, ctx.user, `Leave ${input.decision}`, "leave", row.id, input.note);
    return { ok: true };
  }),
  postAnnouncement: managerProcedure.input(z2.object({ title: z2.string().min(2).max(240), body: z2.string().min(2).max(6e3), kind: z2.enum(["company", "task_update", "deadline", "notice"]) })).mutation(async ({ ctx, input }) => {
    const db = await database();
    const [created] = await db.insert(announcements).values({ ...input, createdBy: ctx.user.id });
    await audit(db, ctx.user, "Announcement posted", "announcement", Number(created.insertId), input.title);
    return { ok: true };
  }),
  createTeamAccount: ceoSensitiveProcedure.input(z2.object({ email: z2.string().email().max(320), fullName: z2.string().min(1).max(160), appRole: z2.enum(["manager", "employee"]) })).mutation(async ({ ctx, input }) => {
    const db = await database();
    const email = input.email.trim().toLowerCase();
    if (ctx.user.email?.toLowerCase() === email) throw new TRPCError3({ code: "BAD_REQUEST", message: "CEO identity cannot be provisioned as staff." });
    const existing = (await db.select().from(teamAccounts).where(eq2(teamAccounts.email, email)).limit(1))[0];
    if (existing) throw new TRPCError3({ code: "CONFLICT", message: "This email already has a team account." });
    const [created] = await db.insert(teamAccounts).values({ email, fullName: input.fullName, appRole: input.appRole, status: "invited", createdBy: ctx.user.id });
    const accountId = Number(created.insertId);
    const pendingUser = (await db.select().from(users).where(eq2(users.email, email)).limit(1))[0];
    if (pendingUser && pendingUser.appRole === "pending") {
      await db.update(users).set({ appRole: input.appRole, accountStatus: "active" }).where(eq2(users.id, pendingUser.id));
      await db.update(teamAccounts).set({ status: "active", userId: pendingUser.id }).where(eq2(teamAccounts.id, accountId));
    }
    await audit(db, ctx.user, "Team account invited", "team_account", accountId, `${input.appRole}: ${email}`);
    return { ok: true };
  }),
  setTeamStatus: ceoSensitiveProcedure.input(z2.object({ id: z2.number().int().positive(), status: z2.enum(["active", "suspended", "removed"]) })).mutation(async ({ ctx, input }) => {
    const db = await database();
    const member = (await db.select().from(teamAccounts).where(eq2(teamAccounts.id, input.id)).limit(1))[0];
    if (!member) throw new TRPCError3({ code: "NOT_FOUND" });
    const accountStatus = input.status === "active" ? "active" : "suspended";
    await db.update(teamAccounts).set({ status: input.status }).where(eq2(teamAccounts.id, member.id));
    if (member.userId) await db.update(users).set({ accountStatus, appRole: accountStatus === "active" ? member.appRole : "pending" }).where(eq2(users.id, member.userId));
    await audit(db, ctx.user, `Team account ${input.status}`, "team_account", member.id, member.email);
    return { ok: true };
  }),
  updatePolicy: ceoSensitiveProcedure.input(z2.object({ checkInOpen: z2.string().regex(/^\d{2}:\d{2}$/), checkInClose: z2.string().regex(/^\d{2}:\d{2}$/), workStart: z2.string().regex(/^\d{2}:\d{2}$/), workEnd: z2.string().regex(/^\d{2}:\d{2}$/), fridayEnd: z2.string().regex(/^\d{2}:\d{2}$/), weeklyHoliday: z2.literal("Sunday"), annualLeaveDays: z2.literal(20), legalReviewComplete: z2.boolean(), activated: z2.boolean(), legalReviewNote: z2.string().max(3e3) })).mutation(async ({ ctx, input }) => {
    if (toMinutes(input.checkInClose) <= toMinutes(input.checkInOpen) || toMinutes(input.workEnd) <= toMinutes(input.workStart)) throw new TRPCError3({ code: "BAD_REQUEST", message: "Schedule times are invalid." });
    if (input.activated && (!input.legalReviewComplete || input.legalReviewNote.trim().length < 20)) throw new TRPCError3({ code: "PRECONDITION_FAILED", message: "Record the completed Bangladesh-law review and its reference before activating attendance." });
    if (input.legalReviewComplete && input.legalReviewNote.trim().length < 20) throw new TRPCError3({ code: "BAD_REQUEST", message: "Enter a review date or reference and confirmation (at least 20 characters)." });
    const db = await database();
    const value = JSON.stringify({ ...input, timezone: "Asia/Dhaka" });
    const existing = (await db.select().from(systemSettings).where(eq2(systemSettings.key, "operations")).limit(1))[0];
    if (existing) await db.update(systemSettings).set({ value, updatedBy: ctx.user.id }).where(eq2(systemSettings.key, "operations"));
    else await db.insert(systemSettings).values({ key: "operations", value, updatedBy: ctx.user.id });
    await audit(db, ctx.user, "Work schedule / policy updated", "system_settings", void 0, `Activation: ${input.activated}; legal review: ${input.legalReviewComplete}. ${input.legalReviewNote}`);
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
  const { data: profile, error: profileError } = await supabase.from("profiles").select("id, full_name, email, role, account_status").eq("id", user.id).maybeSingle();
  if (profileError || !profile) return null;
  return { user, profile, token };
}

// server/_core/context.ts
async function createContext(opts) {
  let user = null;
  try {
    const supabase = await authenticateSupabaseRequest(opts.req);
    if (supabase) {
      user = {
        id: 0,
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
    }
  } catch (error) {
    user = null;
  }
  return {
    req: opts.req,
    res: opts.res,
    user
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
