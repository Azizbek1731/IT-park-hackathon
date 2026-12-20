import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { PgDatabase, PgQueryResultHKT } from "drizzle-orm/pg-core";
import * as schema from "./schema";
import { refreshSampleDates, seedIfEmpty } from "./seed";
import { seedDemoAccounts } from "./seed-accounts";

export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

const globalForDb = globalThis as unknown as { __neuroaiDb?: Promise<Db> };

/**
 * One database handle per server process.
 * - DATABASE_URL to Neon (Vercel): Postgres over HTTP.
 * - DATABASE_URL to any other Postgres (own server): a small node-postgres pool.
 * - DATABASE_URL empty (local development): embedded PGlite in .data/pglite,
 *   so nobody has to install Postgres to run the project.
 * Migrations from ./drizzle and the demo seed run once on first use; the dates
 * of the sample history are then checked every hour.
 */
export function getDb(): Promise<Db> {
  globalForDb.__neuroaiDb ??= init().catch((error: unknown) => {
    globalForDb.__neuroaiDb = undefined;
    throw error;
  });
  return globalForDb.__neuroaiDb;
}

async function init(): Promise<Db> {
  const migrationsFolder = path.join(process.cwd(), "drizzle");
  const url = process.env.DATABASE_URL;
  let db: Db;

  if (url && !/\.neon\.tech[/:?]/.test(url)) {
    const { drizzle } = await import("drizzle-orm/node-postgres");
    const { migrate } = await import("drizzle-orm/node-postgres/migrator");
    const pgDb = drizzle({ connection: { connectionString: url, max: 5 }, schema });
    await migrate(pgDb, { migrationsFolder });
    db = pgDb as unknown as Db;
  } else if (url) {
    const { drizzle } = await import("drizzle-orm/neon-http");
    const { migrate } = await import("drizzle-orm/neon-http/migrator");
    const neonDb = drizzle(url, { schema });
    await migrate(neonDb, { migrationsFolder });
    db = neonDb as unknown as Db;
  } else {
    const { drizzle } = await import("drizzle-orm/pglite");
    const { migrate } = await import("drizzle-orm/pglite/migrator");
    // Vercel's filesystem is read-only except /tmp; locally keep data in the project.
    const dataDir = process.env.VERCEL
      ? "/tmp/neuroai-pglite"
      : path.join(process.cwd(), ".data", "pglite");
    await mkdir(dataDir, { recursive: true });
    const pgliteDb = drizzle({ connection: { dataDir }, schema });
    await migrate(pgliteDb, { migrationsFolder });
    db = pgliteDb as unknown as Db;
  }

  await seedIfEmpty(db);
  await seedDemoAccounts(db);
  // The server runs for weeks between deploys, so once at the start is not enough.
  // Old sample dates are no reason to stop the app: log and go on.
  const refresh = () =>
    refreshSampleDates(db).catch((error: unknown) => console.error("Sample dates were not refreshed", error));
  await refresh();
  setInterval(refresh, 60 * 60_000).unref();
  return db;
}
