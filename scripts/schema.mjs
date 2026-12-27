// Creates the tables. Safe to run again: it only adds what is missing.
import { readFileSync } from "node:fs";
import pg from "pg";

if (!process.env.DATABASE_URL) { console.error("Set DATABASE_URL first."); process.exit(1); }
const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query(readFileSync(new URL("../db/schema.sql", import.meta.url), "utf8"));
  console.log("Tables ready.");
} finally {
  await client.end();
}
