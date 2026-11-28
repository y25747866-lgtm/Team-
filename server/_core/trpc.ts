import { NOT_ADMIN_ERR_MSG, UNAUTHED_ERR_MSG } from "@shared/const";
import { initTRPC, TRPCError } from "@trpc/server";
import superjson from "superjson";
import type { TrpcContext } from "./context";

const t = initTRPC.context<TrpcContext>().create({ transformer: superjson });
export const router = t.router;
export const publicProcedure = t.procedure;

const requireUser = t.middleware(async ({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  return next({ ctx: { ...ctx, user: ctx.user } });
});
export const protectedProcedure = t.procedure.use(requireUser);

const requireActive = t.middleware(async ({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  if (ctx.user.accountStatus !== "active" || ctx.user.appRole === "pending") {
    throw new TRPCError({ code: "FORBIDDEN", message: "This account is not yet provisioned by the NexoraOS CEO." });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});
export const activeProcedure = t.procedure.use(requireActive);

const requireManager = t.middleware(async ({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  if (ctx.user.accountStatus !== "active" || !["ceo", "manager"].includes(ctx.user.appRole)) {
    throw new TRPCError({ code: "FORBIDDEN", message: "Manager or CEO access is required." });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});
export const managerProcedure = t.procedure.use(requireManager);

const requireCeo = t.middleware(async ({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  if (ctx.user.accountStatus !== "active" || ctx.user.appRole !== "ceo" || ctx.user.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
  }
  return next({ ctx: { ...ctx, user: ctx.user } });
});
export const ceoProcedure = t.procedure.use(requireCeo);
const requireCeoStepUp = t.middleware(async ({ ctx, next }) => {
  if (!ctx.user) throw new TRPCError({ code: "UNAUTHORIZED", message: UNAUTHED_ERR_MSG });
  if (ctx.user.accountStatus !== "active" || ctx.user.appRole !== "ceo" || ctx.user.role !== "admin") {
    throw new TRPCError({ code: "FORBIDDEN", message: NOT_ADMIN_ERR_MSG });
  }
  const age = ctx.user.sessionIssuedAt ? Date.now() - ctx.user.sessionIssuedAt.getTime() : Number.POSITIVE_INFINITY;
  if (age > 10 * 60 * 1000) throw new TRPCError({ code: "FORBIDDEN", message: "Re-verify the CEO account with Manus sign-in before this sensitive action." });
  return next({ ctx: { ...ctx, user: ctx.user } });
});
export const ceoSensitiveProcedure = t.procedure.use(requireCeoStepUp);
export const adminProcedure = ceoProcedure;
