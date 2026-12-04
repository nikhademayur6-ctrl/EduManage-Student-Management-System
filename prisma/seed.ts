/**
 * Prisma / PostgreSQL Seed Script for EduManage
 * Run with: npx tsx prisma/seed.ts
 */
import 'dotenv/config';
import { Pool } from 'pg';
import { buildInitialSeedState, hashPassword } from '../server/store.ts';

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error('DATABASE_URL is not set. Please configure your Supabase PostgreSQL URI in .env.');
    process.exit(1);
  }

  const pool = new Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
  });

  const state = buildInitialSeedState(hashPassword);

  await pool.query(`
    CREATE TABLE IF NOT EXISTS edumanage_state (
      id TEXT PRIMARY KEY DEFAULT 'primary',
      payload JSONB NOT NULL,
      updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
    );
  `);

  await pool.query(
    `INSERT INTO edumanage_state (id, payload, updated_at)
     VALUES ('primary', $1::jsonb, NOW())
     ON CONFLICT (id) DO UPDATE SET payload = EXCLUDED.payload, updated_at = NOW()`,
    [JSON.stringify(state)]
  );

  console.log('EduManage PostgreSQL seed completed successfully.');
  await pool.end();
}

main().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
