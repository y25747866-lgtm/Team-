import "dotenv/config";
import type { RequestHandler } from "express";
import { createApp } from "../server/_core/app";

let appPromise: Promise<RequestHandler> | undefined;

export default async function handler(req: Parameters<RequestHandler>[0], res: Parameters<RequestHandler>[1]) {
  appPromise ??= createApp().then(app => app as RequestHandler);
  const app = await appPromise;
  return app(req, res, () => undefined);
}
