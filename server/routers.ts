import { COOKIE_NAME } from "@shared/const";
import { getSessionCookieOptions } from "./_core/cookies";
import { systemRouter } from "./_core/systemRouter";
import { publicProcedure, router } from "./_core/trpc";
import { opsRouter } from "./ops";

export const appRouter = router({
  system: systemRouter,
  auth: router({
    me: publicProcedure.query(opts => opts.ctx.user),
    security: publicProcedure.query(({ ctx }) => ({
      reverifyRequired: Boolean(ctx.user?.appRole === "ceo" && (!ctx.user.sessionIssuedAt || Date.now() - ctx.user.sessionIssuedAt.getTime() > 10 * 60 * 1000)),
    })),
    logout: publicProcedure.mutation(({ ctx }) => {
      const cookieOptions = getSessionCookieOptions(ctx.req);
      ctx.res.clearCookie(COOKIE_NAME, { ...cookieOptions, maxAge: -1 });
      return { success: true } as const;
    }),
  }),
  ops: opsRouter,
});

export type AppRouter = typeof appRouter;
