import { int, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

export const users = mysqlTable("users", {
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
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const teamAccounts = mysqlTable("team_accounts", {
  id: int("id").autoincrement().primaryKey(),
  email: varchar("email", { length: 320 }).notNull().unique(),
  fullName: varchar("fullName", { length: 160 }).notNull(),
  appRole: mysqlEnum("appRole", ["manager", "employee"]).notNull(),
  status: mysqlEnum("status", ["invited", "active", "suspended", "removed"]).default("invited").notNull(),
  userId: int("userId"),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const attendance = mysqlTable("attendance", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  workDate: varchar("workDate", { length: 10 }).notNull(),
  status: mysqlEnum("status", ["not_checked_in", "checked_in", "late", "checked_out", "missing_checkout", "approved_leave", "weekly_holiday"]).default("not_checked_in").notNull(),
  checkInAt: timestamp("checkInAt"),
  checkOutAt: timestamp("checkOutAt"),
  lateExplanation: text("lateExplanation"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const tasks = mysqlTable("tasks", {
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
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const taskFiles = mysqlTable("task_files", {
  id: int("id").autoincrement().primaryKey(),
  taskId: int("taskId").notNull(),
  uploadedBy: int("uploadedBy").notNull(),
  fileName: varchar("fileName", { length: 240 }).notNull(),
  contentType: varchar("contentType", { length: 120 }).notNull(),
  storageKey: varchar("storageKey", { length: 500 }).notNull(),
  stableUrl: varchar("stableUrl", { length: 600 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const dailyReports = mysqlTable("daily_reports", {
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
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
}, (table) => [uniqueIndex("daily_reports_user_date_unique").on(table.userId, table.workDate)]);

export const leaveRequests = mysqlTable("leave_requests", {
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
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const announcements = mysqlTable("announcements", {
  id: int("id").autoincrement().primaryKey(),
  title: varchar("title", { length: 240 }).notNull(),
  body: text("body").notNull(),
  kind: mysqlEnum("kind", ["company", "task_update", "deadline", "notice"]).default("company").notNull(),
  createdBy: int("createdBy").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const systemSettings = mysqlTable("system_settings", {
  key: varchar("key", { length: 120 }).primaryKey(),
  value: text("value").notNull(),
  updatedBy: int("updatedBy").notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const auditEvents = mysqlTable("audit_events", {
  id: int("id").autoincrement().primaryKey(),
  actorId: int("actorId").notNull(),
  actorName: varchar("actorName", { length: 160 }).notNull(),
  action: varchar("action", { length: 120 }).notNull(),
  entityType: varchar("entityType", { length: 80 }).notNull(),
  entityId: int("entityId"),
  details: text("details"),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
