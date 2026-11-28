import { createClient, type SupabaseClient } from "@supabase/supabase-js";

function getConfig() {
  const config = window.__MANUS_CONFIG__;
  const url = config?.supabaseUrl;
  const key = config?.supabasePublishableKey;
  if (!url || !key) throw new Error("Supabase authentication is not configured");
  return { url, key };
}

let client: SupabaseClient | undefined;

export function getSupabaseClient() {
  if (typeof window === "undefined") throw new Error("Supabase Auth is browser-only");
  if (!client) {
    const { url, key } = getConfig();
    client = createClient(url, key, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    });
  }
  return client;
}
