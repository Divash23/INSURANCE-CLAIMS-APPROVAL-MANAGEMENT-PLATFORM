import "dotenv/config";

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (value === undefined || value === "") throw new Error(`Missing required env var ${name}`);
  return value;
}

const isTest = process.env.NODE_ENV === "test" || process.env.VITEST === "true";

export const env = {
  nodeEnv: process.env.NODE_ENV ?? "development",
  isProd: process.env.NODE_ENV === "production",
  isTest,
  port: Number(process.env.PORT ?? 3000),
  mongoUri: required("MONGO_URI", isTest ? "mongodb://127.0.0.1:27017/claimflow_test" : "mongodb://127.0.0.1:27017/claimflow"),
  jwtSecret: required("JWT_SECRET", isTest ? "test-secret" : undefined),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN ?? "8h",
  uploadDir: process.env.UPLOAD_DIR ?? "./uploads",
  maxUploadMb: Number(process.env.MAX_UPLOAD_MB ?? 10),
  slaScanIntervalMs: Number(process.env.SLA_SCAN_INTERVAL_MS ?? 60000),
  /** Exposes the one-click demo logins on the sign-in page. Turn off for anything real. */
  demoMode: process.env.DEMO_MODE !== "false",
  /** Secure cookies need HTTPS; local Docker runs on plain http://localhost. */
  cookieSecure: process.env.COOKIE_SECURE === "true",
};
