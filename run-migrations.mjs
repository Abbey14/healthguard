// Temporary script to run missing database migrations
// Run with: node run-migrations.mjs

const SUPABASE_URL = 'https://uzyxzlntgsgcwsxpxbru.supabase.co';
const SERVICE_ROLE_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InV6eXh6bG50Z3NnY3dzeHB4YnJ1Iiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImlhdCI6MTc3MDQ4NTk2OSwiZXhwIjoyMDg2MDYxOTY5fQ.4FlGNIZYHx0stUhl0VVzyU3dwykpas778J-nrhygPBk';

import { createClient } from '@supabase/supabase-js';

const supabase = createClient(SUPABASE_URL, SERVICE_ROLE_KEY);

async function runSQL(sql, label) {
  console.log(`\n=== Running: ${label} ===`);
  const { data, error } = await supabase.rpc('exec_sql', { query: sql });
  if (error) {
    // Try fallback with raw fetch to pg-meta
    console.log(`RPC not available, trying raw query...`);
  }
  console.log(error ? `ERROR: ${error.message}` : 'SUCCESS');
  return { data, error };
}

// Alternative: Just test if tables exist using REST API
async function checkTable(table) {
  const { data, error } = await supabase.from(table).select('*').limit(0);
  if (error && error.code === 'PGRST205') return false; // table not found
  return true;
}

async function main() {
  console.log('Checking which tables are missing...\n');

  const tables = ['medication_tips', 'medicines', 'medication_interactions', 'medications_tracker'];
  for (const t of tables) {
    const exists = await checkTable(t);
    console.log(`  ${t}: ${exists ? '✅ EXISTS' : '❌ MISSING'}`);
  }

  // Check if medications_tracker has medicine_id column
  const { data, error } = await supabase
    .from('medications_tracker')
    .select('medicine_id')
    .limit(0);
  console.log(`  medications_tracker.medicine_id: ${error ? '❌ MISSING' : '✅ EXISTS'}`);

  console.log('\n--- To fix this, run these SQL files in Supabase Dashboard SQL Editor ---');
  console.log('1. supabase/migrations/012_medication_tips.sql');
  console.log('2. supabase/migrations/013_medicines_database.sql');
  console.log('3. supabase/migrations/014_medicines_tracker_link.sql');
  console.log('\nGo to: https://supabase.com/dashboard/project/uzyxzlntgsgcwsxpxbru/sql');
}

main().catch(console.error);
