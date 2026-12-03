import "dotenv/config";
import { getDb } from "./db";
import { DEMO_PASSWORD, seedDemoData } from "./seed";

const db = await getDb();
if (!db) {
  console.error("Database is not available");
  process.exit(1);
}
const r = await seedDemoData(db);
console.log(
  r.created
    ? `Seeded ${r.reports} reports, ${r.claims} claims, ${r.users} demo users (password: ${DEMO_PASSWORD}).`
    : "Demo data already exists, nothing changed."
);
process.exit(0);
