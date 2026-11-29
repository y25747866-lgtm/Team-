import type { CreateExpressContextOptions } from "@trpc/server/adapters/express";
import type { AuthenticatedUser } from "./sdk";
import { authenticateSupabaseRequest } from "./supabaseAuth";

export type TrpcContext = {
  req: CreateExpressContextOptions["req"];
  res: CreateExpressContextOptions["res"];
  user: AuthenticatedUser | null;
};

export async function createContext(
  opts: CreateExpressContextOptions
): Promise<TrpcContext> {
  let user: AuthenticatedUser | null = null;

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
        updatedAt: new Date(),
        lastSignedIn: new Date(),
        sessionIssuedAt: new Date(),
      } as AuthenticatedUser;
    }
  } catch (error) {
    // Authentication is optional for public procedures. Invalid Supabase
    // credentials never fall through to a second authentication provider.
    user = null;
  }

  return {
    req: opts.req,
    res: opts.res,
    user,
  };
}
