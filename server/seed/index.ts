import { connectDatabase, disconnectDatabase } from "../config/db";
import { DEMO_PASSWORD, seedDatabase } from "./seed";

async function main() {
  await connectDatabase();
  console.log("Seeding demo data (fake organizations, people and claims)…");
  const started = Date.now();
  await seedDatabase();
  console.log(`Done in ${((Date.now() - started) / 1000).toFixed(1)}s. All accounts use the password: ${DEMO_PASSWORD}`);
  console.log("Try: superadmin@claimflow.test, admin1@aarohan.test, officer1@aarohan.test, reviewer1@aarohan.test, customer1@aarohan.test");
  await disconnectDatabase();
}

main().catch(async (error) => {
  console.error("[Seed] Error:", error);
  await disconnectDatabase();
  process.exit(1);
});
