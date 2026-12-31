// Creates the database, tables, admin account and sample data. Run once: npm run setup
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

async function main() {
  const { DB_HOST, DB_USER, DB_PASSWORD, DB_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (!ADMIN_EMAIL || !ADMIN_PASSWORD || ADMIN_PASSWORD === 'choose-admin-password') {
    throw new Error('Set your own ADMIN_EMAIL and ADMIN_PASSWORD in .env first');
  }
  const root = await mysql.createConnection({ host: DB_HOST, user: DB_USER, password: DB_PASSWORD });
  await root.query(`CREATE DATABASE IF NOT EXISTS \`${DB_NAME}\``);
  await root.end();

  const { pool, query, stamp } = require('./db');
  const { hashPassword } = require('./auth');
  const schema = fs.readFileSync(path.join(__dirname, '..', 'database', 'schema.sql'), 'utf8');
  for (const sql of schema.split(';').map((s) => s.trim()).filter(Boolean)) await query(sql);

  const email = ADMIN_EMAIL.toLowerCase();
  if (!(await query('SELECT id FROM users WHERE email = ?', [email])).length) {
    await query('INSERT INTO users (name, email, password_hash, role, created_at) VALUES (?,?,?,?,?)',
      ['Admin', email, hashPassword(ADMIN_PASSWORD), 'admin', stamp()]);
  }

  if (!(await query('SELECT id FROM locations LIMIT 1')).length) {
    const places = [
      ['Iskcon Cross Road, Ahmedabad', 23.0258, 72.5076, 300],
      ['Paldi Cross Road, Ahmedabad', 23.0127, 72.5625, 220],
      ['Kalupur Station, Ahmedabad', 23.0256, 72.6008, 250],
      ['Shivranjani Cross Road, Ahmedabad', 23.0247, 72.5319, 260],
      ['Income Tax Circle, Ahmedabad', 23.0445, 72.5697, 240],
    ];
    for (const p of places) await query('INSERT INTO locations (name, lat, lng, capacity) VALUES (?,?,?,?)', p);

    // Sample readings for the last 24 hours (random demo data, not real traffic)
    const locations = await query('SELECT * FROM locations');
    for (let h = 23; h >= 0; h--) {
      const time = new Date(Date.now() - h * 3600000);
      const hour = time.getHours();
      const peak = (hour >= 8 && hour <= 11) || (hour >= 17 && hour <= 20);
      for (const l of locations) {
        const load = (peak ? 0.6 : hour < 6 ? 0.1 : 0.35) + Math.random() * 0.25;
        const total = Math.round(l.capacity * load);
        const cars = Math.round(total * 0.4), bikes = Math.round(total * 0.45), buses = Math.round(total * 0.07);
        await query('INSERT INTO traffic_data (location_id, cars, bikes, buses, trucks, vehicle_count, avg_speed, recorded_at) VALUES (?,?,?,?,?,?,?,?)',
          [l.id, cars, bikes, buses, total - cars - bikes - buses, total, Math.round(55 - load * 45), stamp(time)]);
      }
    }
  }
  console.log('Setup complete');
  await pool.end();
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});
