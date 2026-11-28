import { createClient } from "@supabase/supabase-js";
import type { Request } from "express";
import { ENV } from "./env";

export type SupabaseProfile = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: "ceo" | "manager" | "employee";
  account_status: "pending" | "active" | "suspended" | "deactivated";
};

function bearerToken(req: Request) {
  const value = req.headers.authorization;
  return typeof value === "string" && value.startsWith("Bearer ") ? value.slice(7).trim() : "";
}

export async function authenticateSupabaseRequest(req: Request) {
  const token = bearerToken(req);
  if (!token || !ENV.supabaseUrl || !ENV.supabasePublishableKey) return null;

  const supabase = createClient(ENV.supabaseUrl, ENV.supabasePublishableKey, {
    auth: { autoRefreshToken: false, persistSession: false },
    global: { headers: { Authorization: `Bearer ${token}` } },
  });
  const { data: { user }, error: userError } = await supabase.auth.getUser(token);
  if (userError || !user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("id, full_name, email, role, account_status")
    .eq("id", user.id)
    .maybeSingle();
  if (profileError || !profile) return null;

  return { user, profile: profile as SupabaseProfile, token };
}
