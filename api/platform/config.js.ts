function publicConfig(env: NodeJS.ProcessEnv = process.env) {
  return {
    projectId: env.MANUS_PROJECT_ID ?? "",
    oauthPortalUrl: env.MANUS_OAUTH_PORTAL_URL ?? "",
    apiUrl: env.MANUS_API_URL ?? "",
    apiBrowserKey: env.MANUS_API_BROWSER_KEY ?? "",
    supabaseUrl: env.SUPABASE_URL ?? "",
    supabasePublishableKey: env.SUPABASE_PUBLISHABLE_KEY ?? "",
  };
}

export default function handler(_req: unknown, res: {
  setHeader: (name: string, value: string) => void;
  end: (body?: string) => void;
}) {
  res.setHeader("Cache-Control", "no-store");
  res.setHeader("Content-Type", "application/javascript; charset=utf-8");
  const json = JSON.stringify(publicConfig()).replaceAll("<", "\\u003c");
  return res.end(`window.__MANUS_CONFIG__=${json};`);
}
