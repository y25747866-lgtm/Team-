import { z } from "zod";
import { and, desc, eq, inArray } from "drizzle-orm";
import { announcements, attendance, auditEvents, dailyReports, leaveRequests, systemSettings, tasks, taskFiles, teamAccounts, users } from "../drizzle/schema";
import { getDb } from "./db";
import { activeProcedure, ceoProcedure, ceoSensitiveProcedure, managerProcedure, router } from "./_core/trpc";
import { TRPCError } from "@trpc/server";
import { storagePut } from "./storage";

const defaultPolicy = {
  timezone: "Asia/Dhaka", checkInOpen: "13:45", checkInClose: "14:00", workStart: "14:00", workEnd: "18:00", fridayEnd: "16:00", weeklyHoliday: "Sunday", annualLeaveDays: 20, legalReviewComplete: false, legalReviewNote: "", activated: false,
};
const todayDhaka = (date = new Date()) => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dhaka", year: "numeric", month: "2-digit", day: "2-digit" }).format(date);
const dhakaParts = (date = new Date()) => {
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone: "Asia/Dhaka", weekday: "short", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  return Object.fromEntries(parts.map(p => [p.type, p.value]));
};
const toMinutes = (value: string) => { const [h, m] = value.split(":").map(Number); return h * 60 + m; };
const policyFor = async (db: NonNullable<Awaited<ReturnType<typeof getDb>>>) => {
  const row = (await db.select().from(systemSettings).where(eq(systemSettings.key, "operations")).limit(1))[0];
  if (!row) return defaultPolicy;
  try { return { ...defaultPolicy, ...JSON.parse(row.value) }; } catch { return defaultPolicy; }
};
const audit = async (db: NonNullable<Awaited<ReturnType<typeof getDb>>>, actor: { id: number; name: string | null }, action: string, entityType: string, entityId?: number, details?: string) => {
  await db.insert(auditEvents).values({ actorId: actor.id, actorName: actor.name || "NexoraOS user", action, entityType, entityId: entityId ?? null, details: details ?? null });
};
const database = async () => {
  const db = await getDb();
  if (!db) throw new TRPCError({ code: "INTERNAL_SERVER_ERROR", message: "Database connection is not available." });
  return db;
};

export const opsRouter = router({
  workspace: activeProcedure.query(async ({ ctx }) => {
    const db = await database();
    const role = ctx.user.appRole;
    const isLead = role === "ceo" || role === "manager";
    const visibleUsers = isLead
      ? await db.select({ id: users.id, name: users.name, email: users.email, appRole: users.appRole, accountStatus: users.accountStatus }).from(users).where(and(eq(users.appRole, "employee"), eq(users.accountStatus, "active"))).limit(100)
      : [];
    const ids = isLead ? visibleUsers.map(u => u.id) : [ctx.user.id];
    const [attendanceRows, taskRows, reportRows, leaveRows, announcementRows, policy] = await Promise.all([
      ids.length ? db.select().from(attendance).where(inArray(attendance.userId, ids)).orderBy(desc(attendance.workDate)).limit(120) : Promise.resolve([]),
      isLead ? db.select().from(tasks).orderBy(desc(tasks.createdAt)).limit(150) : db.select().from(tasks).where(eq(tasks.assignedTo, ctx.user.id)).orderBy(desc(tasks.createdAt)).limit(100),
      ids.length ? db.select().from(dailyReports).where(inArray(dailyReports.userId, ids)).orderBy(desc(dailyReports.workDate)).limit(120) : Promise.resolve([]),
      isLead ? db.select().from(leaveRequests).orderBy(desc(leaveRequests.createdAt)).limit(100) : db.select().from(leaveRequests).where(eq(leaveRequests.userId, ctx.user.id)).orderBy(desc(leaveRequests.createdAt)).limit(50),
      db.select().from(announcements).orderBy(desc(announcements.createdAt)).limit(50),
      policyFor(db),
    ]);
    const files = taskRows.length ? await db.select().from(taskFiles).where(inArray(taskFiles.taskId, taskRows.map(t => t.id))).orderBy(desc(taskFiles.createdAt)).limit(150) : [];
    const today = todayDhaka();
    const todayAttendance = ids.map(id => attendanceRows.find(a => a.userId === id && a.workDate === today)).filter(Boolean);
    const todayReports = reportRows.filter(r => r.workDate === today);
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
        checkedIn: todayAttendance.filter(a => a?.status === "checked_in" || a?.status === "late").length,
        late: todayAttendance.filter(a => a?.status === "late").length,
        checkedOut: todayAttendance.filter(a => a?.status === "checked_out").length,
        reports: todayReports.length,
        assignedToday: taskRows.filter(t => t.assignmentDate === today).length,
        inProgress: taskRows.filter(t => t.status === "in_progress").length,
        completed: taskRows.filter(t => t.status === "approved").length,
        awaiting: taskRows.filter(t => t.status === "submitted").length,
        blocked: taskRows.filter(t => t.status === "blocked").length,
        overdue: taskRows.filter(t => t.deadlineAt && new Date(t.deadlineAt).getTime() < Date.now() && t.status !== "approved").length,
        onLeave: leaveRows.filter(l => l.status === "approved" && l.startDate <= today && l.endDate >= today).length,
      },
    };
  }),
  checkIn: activeProcedure.input(z.object({ explanation: z.string().max(2000).optional() })).mutation(async ({ ctx, input }) => {
    const db = await database(); const policy = await policyFor(db); const now = new Date(); const parts = dhakaParts(now);
    if (!policy.activated || !policy.legalReviewComplete) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Attendance is unavailable until the proposed schedule has been reviewed under applicable Bangladesh law and activated by the CEO." });
    if (parts.weekday === "Sun") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Sunday is configured as a weekly holiday." });
    const minutes = Number(parts.hour) * 60 + Number(parts.minute);
    if (minutes < toMinutes(policy.checkInOpen)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: `Check-in opens at ${policy.checkInOpen} Dhaka time.` });
    const late = minutes > toMinutes(policy.checkInClose);
    if (late && !input.explanation?.trim()) throw new TRPCError({ code: "BAD_REQUEST", message: "Please provide an explanation for this late check-in." });
    const workDate = todayDhaka(now);
    const existing = (await db.select().from(attendance).where(and(eq(attendance.userId, ctx.user.id), eq(attendance.workDate, workDate))).limit(1))[0];
    if (existing?.checkInAt) throw new TRPCError({ code: "CONFLICT", message: "A check-in has already been recorded for today." });
    if (existing) await db.update(attendance).set({ status: late ? "late" : "checked_in", checkInAt: now, lateExplanation: input.explanation ?? null }).where(eq(attendance.id, existing.id));
    else await db.insert(attendance).values({ userId: ctx.user.id, workDate, status: late ? "late" : "checked_in", checkInAt: now, lateExplanation: input.explanation ?? null });
    await audit(db, ctx.user, late ? "Late check-in" : "Check-in", "attendance", existing?.id, input.explanation);
    return { status: late ? "late" : "checked_in", at: now };
  }),
  checkOut: activeProcedure.mutation(async ({ ctx }) => {
    const db = await database(); const today = todayDhaka();
    const row = (await db.select().from(attendance).where(and(eq(attendance.userId, ctx.user.id), eq(attendance.workDate, today))).limit(1))[0];
    if (!row?.checkInAt) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Check in before checking out." });
    if (row.checkOutAt) throw new TRPCError({ code: "CONFLICT", message: "A check-out has already been recorded." });
    const now = new Date(); await db.update(attendance).set({ status: "checked_out", checkOutAt: now }).where(eq(attendance.id, row.id));
    await audit(db, ctx.user, "Check-out", "attendance", row.id); return { at: now };
  }),
  createTask: managerProcedure.input(z.object({ title: z.string().min(2).max(240), instructions: z.string().min(2).max(8000), assignedTo: z.number().int().positive(), priority: z.enum(["low", "normal", "high", "urgent"]), startDate: z.string().optional(), deadlineAt: z.string().optional(), expectedResult: z.string().max(3000).optional(), acceptanceCriteria: z.string().max(3000).optional(), referencesText: z.string().max(3000).optional() })).mutation(async ({ ctx, input }) => {
    const db = await database(); const assignee = (await db.select({ id: users.id, appRole: users.appRole, accountStatus: users.accountStatus }).from(users).where(eq(users.id, input.assignedTo)).limit(1))[0];
    if (!assignee || assignee.appRole !== "employee" || assignee.accountStatus !== "active") throw new TRPCError({ code: "BAD_REQUEST", message: "Choose an active employee." });
    const deadline = input.deadlineAt ? new Date(input.deadlineAt) : null;
    if (deadline && Number.isNaN(deadline.getTime())) throw new TRPCError({ code: "BAD_REQUEST", message: "Invalid deadline." });
    const [created] = await db.insert(tasks).values({ title: input.title, instructions: input.instructions, assignedTo: input.assignedTo, priority: input.priority, assignmentDate: todayDhaka(), startDate: input.startDate || null, deadlineAt: deadline, expectedResult: input.expectedResult || null, acceptanceCriteria: input.acceptanceCriteria || null, referencesText: input.referencesText || null, createdBy: ctx.user.id });
    const id = Number(created.insertId); await audit(db, ctx.user, "Task assigned", "task", id, input.title); return { id };
  }),
  acknowledgeTask: activeProcedure.input(z.object({ id: z.number().int().positive() })).mutation(async ({ ctx, input }) => {
    const db = await database(); const task = (await db.select().from(tasks).where(eq(tasks.id, input.id)).limit(1))[0];
    if (!task || task.assignedTo !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND" });
    if (task.acknowledgedAt) return { ok: true };
    await db.update(tasks).set({ acknowledgedAt: new Date(), status: "in_progress" }).where(eq(tasks.id, task.id));
    await audit(db, ctx.user, "Task acknowledged", "task", task.id, "Receipt acknowledged; not a signature or completion."); return { ok: true };
  }),
  updateTaskStatus: activeProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["in_progress", "blocked"]), note: z.string().max(2000).optional() })).mutation(async ({ ctx, input }) => {
    const db = await database(); const task = (await db.select().from(tasks).where(eq(tasks.id, input.id)).limit(1))[0];
    if (!task || task.assignedTo !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND" });
    if (!["in_progress", "blocked"].includes(task.status)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Only acknowledged work can be updated." });
    await db.update(tasks).set({ status: input.status, completionNotes: input.note ?? task.completionNotes }).where(eq(tasks.id, task.id));
    await audit(db, ctx.user, input.status === "blocked" ? "Task blocked" : "Task progress updated", "task", task.id, input.note); return { ok: true };
  }),
  uploadTaskFile: activeProcedure.input(z.object({ taskId: z.number().int().positive(), fileName: z.string().min(1).max(240), contentType: z.enum(["application/pdf", "image/png", "image/jpeg", "text/plain", "text/csv"]), base64: z.string().min(1).max(7_100_000) })).mutation(async ({ ctx, input }) => {
    const db = await database(); const task = (await db.select().from(tasks).where(eq(tasks.id, input.taskId)).limit(1))[0];
    if (!task || task.assignedTo !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND" });
    const safeName = input.fileName.replace(/[^a-zA-Z0-9._-]/g, "_").slice(-180) || "attachment";
    const bytes = Buffer.from(input.base64, "base64");
    if (bytes.length > 5 * 1024 * 1024 || bytes.length === 0) throw new TRPCError({ code: "PAYLOAD_TOO_LARGE", message: "Files must be between 1 byte and 5 MB." });
    const saved = await storagePut(`nexora/tasks/${task.id}/${safeName}`, bytes, input.contentType);
    const [file] = await db.insert(taskFiles).values({ taskId: task.id, uploadedBy: ctx.user.id, fileName: input.fileName, contentType: input.contentType, storageKey: saved.key, stableUrl: saved.url });
    await audit(db, ctx.user, "Task evidence uploaded", "task_file", Number(file.insertId), input.fileName); return { ok: true, url: saved.url };
  }),
  submitTask: activeProcedure.input(z.object({ id: z.number().int().positive(), notes: z.string().min(1).max(4000), evidence: z.string().max(4000).optional() })).mutation(async ({ ctx, input }) => {
    const db = await database(); const task = (await db.select().from(tasks).where(eq(tasks.id, input.id)).limit(1))[0];
    if (!task || task.assignedTo !== ctx.user.id) throw new TRPCError({ code: "NOT_FOUND" });
    if (!task.acknowledgedAt || !["in_progress", "blocked", "needs_changes"].includes(task.status)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Acknowledge the assignment and update its progress before submitting." });
    await db.update(tasks).set({ status: "submitted", completionNotes: input.notes, attachmentsText: input.evidence || task.attachmentsText }).where(eq(tasks.id, task.id));
    await audit(db, ctx.user, "Work submitted", "task", task.id, input.notes); return { ok: true };
  }),
  reviewTask: managerProcedure.input(z.object({ id: z.number().int().positive(), decision: z.enum(["approved", "needs_changes"]), note: z.string().min(1).max(3000) })).mutation(async ({ ctx, input }) => {
    const db = await database(); const task = (await db.select().from(tasks).where(eq(tasks.id, input.id)).limit(1))[0];
    if (!task || task.status !== "submitted") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Only submitted work can be reviewed." });
    if (task.assignedTo === ctx.user.id) throw new TRPCError({ code: "FORBIDDEN", message: "You cannot approve your own work." });
    await db.update(tasks).set({ status: input.decision, reviewNote: input.note }).where(eq(tasks.id, task.id));
    await audit(db, ctx.user, input.decision === "approved" ? "Task approved" : "Changes requested", "task", task.id, input.note); return { ok: true };
  }),
  saveDailyReport: activeProcedure.input(z.object({ dailyPlan: z.string().min(1).max(5000), completed: z.string().min(1).max(5000), currentWork: z.string().min(1).max(5000), unfinished: z.string().min(1).max(5000), unfinishedReason: z.string().min(1).max(5000), problems: z.string().min(1).max(5000), nextWork: z.string().min(1).max(5000), evidence: z.string().max(4000).optional() })).mutation(async ({ ctx, input }) => {
    const db = await database(); const workDate = todayDhaka();
    const existing = (await db.select().from(dailyReports).where(and(eq(dailyReports.userId, ctx.user.id), eq(dailyReports.workDate, workDate))).limit(1))[0];
    let reportId: number;
    if (existing) {
      await db.update(dailyReports).set(input).where(eq(dailyReports.id, existing.id));
      reportId = existing.id;
    } else {
      const [created] = await db.insert(dailyReports).values({ userId: ctx.user.id, workDate, ...input });
      reportId = Number(created.insertId);
    }
    await audit(db, ctx.user, existing ? "Daily report updated" : "Daily report submitted", "daily_report", reportId); return { ok: true };
  }),
  requestLeave: activeProcedure.input(z.object({ startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), reason: z.string().max(3000).optional(), handover: z.string().max(3000).optional() })).mutation(async ({ ctx, input }) => {
    if (input.endDate < input.startDate) throw new TRPCError({ code: "BAD_REQUEST", message: "End date must be on or after start date." });
    const db = await database(); const [created] = await db.insert(leaveRequests).values({ userId: ctx.user.id, startDate: input.startDate, endDate: input.endDate, reason: input.reason || null, handover: input.handover || null });
    await audit(db, ctx.user, "Leave requested", "leave", Number(created.insertId), `${input.startDate} – ${input.endDate}`); return { ok: true };
  }),
  decideLeave: managerProcedure.input(z.object({ id: z.number().int().positive(), decision: z.enum(["approved", "rejected", "escalated"]), note: z.string().min(1).max(3000) })).mutation(async ({ ctx, input }) => {
    const db = await database(); const row = (await db.select().from(leaveRequests).where(eq(leaveRequests.id, input.id)).limit(1))[0];
    if (!row || row.status !== "pending") throw new TRPCError({ code: "PRECONDITION_FAILED", message: "This request is no longer pending." });
    if (row.userId === ctx.user.id && ctx.user.appRole !== "ceo") throw new TRPCError({ code: "FORBIDDEN", message: "Managers cannot decide their own leave request." });
    await db.update(leaveRequests).set({ status: input.decision, decisionNote: input.note, decidedBy: ctx.user.id }).where(eq(leaveRequests.id, row.id));
    await audit(db, ctx.user, `Leave ${input.decision}`, "leave", row.id, input.note); return { ok: true };
  }),
  postAnnouncement: managerProcedure.input(z.object({ title: z.string().min(2).max(240), body: z.string().min(2).max(6000), kind: z.enum(["company", "task_update", "deadline", "notice"]) })).mutation(async ({ ctx, input }) => {
    const db = await database(); const [created] = await db.insert(announcements).values({ ...input, createdBy: ctx.user.id });
    await audit(db, ctx.user, "Announcement posted", "announcement", Number(created.insertId), input.title); return { ok: true };
  }),
  createTeamAccount: ceoSensitiveProcedure.input(z.object({ email: z.string().email().max(320), fullName: z.string().min(1).max(160), appRole: z.enum(["manager", "employee"]) })).mutation(async ({ ctx, input }) => {
    const db = await database(); const email = input.email.trim().toLowerCase();
    if (ctx.user.email?.toLowerCase() === email) throw new TRPCError({ code: "BAD_REQUEST", message: "CEO identity cannot be provisioned as staff." });
    const existing = (await db.select().from(teamAccounts).where(eq(teamAccounts.email, email)).limit(1))[0];
    if (existing) throw new TRPCError({ code: "CONFLICT", message: "This email already has a team account." });
    const [created] = await db.insert(teamAccounts).values({ email, fullName: input.fullName, appRole: input.appRole, status: "invited", createdBy: ctx.user.id });
    const accountId = Number(created.insertId);
    const pendingUser = (await db.select().from(users).where(eq(users.email, email)).limit(1))[0];
    if (pendingUser && pendingUser.appRole === "pending") {
      await db.update(users).set({ appRole: input.appRole, accountStatus: "active" }).where(eq(users.id, pendingUser.id));
      await db.update(teamAccounts).set({ status: "active", userId: pendingUser.id }).where(eq(teamAccounts.id, accountId));
    }
    await audit(db, ctx.user, "Team account invited", "team_account", accountId, `${input.appRole}: ${email}`); return { ok: true };
  }),
  setTeamStatus: ceoSensitiveProcedure.input(z.object({ id: z.number().int().positive(), status: z.enum(["active", "suspended", "removed"]) })).mutation(async ({ ctx, input }) => {
    const db = await database(); const member = (await db.select().from(teamAccounts).where(eq(teamAccounts.id, input.id)).limit(1))[0];
    if (!member) throw new TRPCError({ code: "NOT_FOUND" });
    const accountStatus = input.status === "active" ? "active" : "suspended";
    await db.update(teamAccounts).set({ status: input.status }).where(eq(teamAccounts.id, member.id));
    if (member.userId) await db.update(users).set({ accountStatus, appRole: accountStatus === "active" ? member.appRole : "pending" }).where(eq(users.id, member.userId));
    await audit(db, ctx.user, `Team account ${input.status}`, "team_account", member.id, member.email); return { ok: true };
  }),
  updatePolicy: ceoSensitiveProcedure.input(z.object({ checkInOpen: z.string().regex(/^\d{2}:\d{2}$/), checkInClose: z.string().regex(/^\d{2}:\d{2}$/), workStart: z.string().regex(/^\d{2}:\d{2}$/), workEnd: z.string().regex(/^\d{2}:\d{2}$/), fridayEnd: z.string().regex(/^\d{2}:\d{2}$/), weeklyHoliday: z.literal("Sunday"), annualLeaveDays: z.literal(20), legalReviewComplete: z.boolean(), activated: z.boolean(), legalReviewNote: z.string().max(3000) })).mutation(async ({ ctx, input }) => {
    if (toMinutes(input.checkInClose) <= toMinutes(input.checkInOpen) || toMinutes(input.workEnd) <= toMinutes(input.workStart)) throw new TRPCError({ code: "BAD_REQUEST", message: "Schedule times are invalid." });
    if (input.activated && (!input.legalReviewComplete || input.legalReviewNote.trim().length < 20)) throw new TRPCError({ code: "PRECONDITION_FAILED", message: "Record the completed Bangladesh-law review and its reference before activating attendance." });
    if (input.legalReviewComplete && input.legalReviewNote.trim().length < 20) throw new TRPCError({ code: "BAD_REQUEST", message: "Enter a review date or reference and confirmation (at least 20 characters)." });
    const db = await database(); const value = JSON.stringify({ ...input, timezone: "Asia/Dhaka" });
    const existing = (await db.select().from(systemSettings).where(eq(systemSettings.key, "operations")).limit(1))[0];
    if (existing) await db.update(systemSettings).set({ value, updatedBy: ctx.user.id }).where(eq(systemSettings.key, "operations"));
    else await db.insert(systemSettings).values({ key: "operations", value, updatedBy: ctx.user.id });
    await audit(db, ctx.user, "Work schedule / policy updated", "system_settings", undefined, `Activation: ${input.activated}; legal review: ${input.legalReviewComplete}. ${input.legalReviewNote}`); return { ok: true };
  }),
});
