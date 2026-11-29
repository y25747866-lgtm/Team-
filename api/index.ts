import { createApp } from "../server/_core/app";

type VercelRequest = { method?: string; url?: string };
type VercelResponse = {
  status: (code: number) => VercelResponse;
  json: (body: unknown) => void;
  setHeader: (name: string, value: string) => void;
  end: (body?: string) => void;
};

type ExpressHandler = (req: VercelRequest, res: VercelResponse, next?: () => void) => unknown;
let appPromise: Promise<ExpressHandler> | undefined;

function publicPlatformScript() {
  const config = {
    projectId: process.env.MANUS_PROJECT_ID ?? "",
    oauthPortalUrl: process.env.MANUS_OAUTH_PORTAL_URL ?? "",
    apiUrl: process.env.MANUS_API_URL ?? "",
    apiBrowserKey: process.env.MANUS_API_BROWSER_KEY ?? "",
    supabaseUrl: process.env.SUPABASE_URL ?? "",
    supabasePublishableKey: process.env.SUPABASE_PUBLISHABLE_KEY ?? "",
  };
  const json = JSON.stringify(config).replaceAll("<", "\\u003c");
  return `window.__MANUS_CONFIG__=${json};`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  const pathname = (req.url ?? "").split("?", 1)[0];

  if (pathname === "/api/health") {
    return res.status(200).json({ status: "ok" });
  }

  if (pathname === "/api/platform/config.js") {
    res.setHeader("Cache-Control", "no-store");
    res.setHeader("Content-Type", "application/javascript; charset=utf-8");
    return res.end(publicPlatformScript());
  }

  try {
    appPromise ??= createApp().then(app => app as unknown as ExpressHandler);
    const app = await appPromise;
    return app(req, res, () => undefined);
  } catch (error) {
    console.error("API initialization failed:", error);
    return res.status(500).json({ error: "API initialization failed" });
  }
}
