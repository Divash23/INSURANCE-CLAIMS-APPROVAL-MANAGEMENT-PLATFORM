import next from "next";
import { env } from "./config/env";
import { connectDatabase } from "./config/db";
import { createApiApp } from "./app";
import { startSlaMonitor } from "./services/sla.service";

/**
 * Single process: Express serves /api/*, and every other request is handed to Next.js.
 * One port, one container, no CORS.
 */
async function bootstrap() {
  await connectDatabase();
  const nextApp = next({ dev: !env.isProd, dir: process.cwd() });
  const handle = nextApp.getRequestHandler();
  await nextApp.prepare();

  const app = createApiApp();
  // API 404s/errors are handled inside createApiApp; everything else is a page.
  app.all("/{*splat}", (req, res) => handle(req, res));

  app.listen(env.port, () => {
    console.log(`[Server] ClaimFlow ready on http://localhost:${env.port} (${env.nodeEnv})`);
  });
  startSlaMonitor(env.slaScanIntervalMs);
}

bootstrap().catch((error) => {
  console.error("[Server] [Bootstrap] Error:", error);
  process.exit(1);
});
