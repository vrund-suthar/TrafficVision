const router = require('express').Router();
const { query, stamp } = require('../db');
const { requireLogin, requireAdmin, wrap } = require('../auth');
const { congestion, addReading } = require('../traffic');

router.use(requireLogin);

const findLocation = async (id) => (await query('SELECT * FROM locations WHERE id = ?', [Number(id) || 0]))[0];

// Latest status of every location (dashboard + live map)
async function liveStatus() {
  const rows = await query(`
    SELECT l.id, l.name, l.lat, l.lng, l.capacity, t.cars, t.bikes, t.buses, t.trucks,
           t.vehicle_count, t.avg_speed, t.recorded_at
    FROM locations l
    LEFT JOIN traffic_data t ON t.id = (SELECT MAX(id) FROM traffic_data WHERE location_id = l.id)
    ORDER BY l.id`);
  return rows.map((r) => ({ ...r, level: r.vehicle_count == null ? 'No data' : congestion(r.vehicle_count, r.capacity, r.avg_speed) }));
}

router.get('/locations', wrap(async (req, res) => res.json(await liveStatus())));

router.get('/records', wrap(async (req, res) => {
  res.json(await query(`
    SELECT t.*, l.name AS location FROM traffic_data t JOIN locations l ON l.id = t.location_id
    ORDER BY t.id DESC LIMIT 50`));
}));

router.post('/records', wrap(async (req, res) => {
  const location = await findLocation(req.body.location_id);
  const r = {};
  for (const k of ['cars', 'bikes', 'buses', 'trucks', 'avg_speed']) r[k] = Number(req.body[k]);
  const counts = [r.cars, r.bikes, r.buses, r.trucks];
  if (!location || counts.some((n) => !Number.isInteger(n) || n < 0) || !(r.avg_speed >= 0 && r.avg_speed <= 200)) {
    return res.status(400).json({ error: 'Enter a location, whole vehicle counts and speed 0-200' });
  }
  res.status(201).json(await addReading(location, r));
}));

router.delete('/records/:id', requireAdmin, wrap(async (req, res) => {
  await query('DELETE FROM traffic_data WHERE id = ?', [Number(req.params.id)]);
  res.json({ message: 'Deleted' });
}));

// Demo data: one random reading for each location
router.post('/simulate', requireAdmin, wrap(async (req, res) => {
  const locations = await query('SELECT * FROM locations');
  for (const l of locations) {
    const load = 0.2 + Math.random() * 0.75;
    const total = Math.round(l.capacity * load);
    const cars = Math.round(total * 0.4), bikes = Math.round(total * 0.45), buses = Math.round(total * 0.07);
    await addReading(l, { cars, bikes, buses, trucks: Math.max(0, total - cars - bikes - buses), avg_speed: Math.round(55 - load * 45) });
  }
  res.json({ added: locations.length });
}));

router.get('/analysis', wrap(async (req, res) => {
  const hourly = await query(`
    SELECT SUBSTR(recorded_at, 12, 2) AS hour, AVG(vehicle_count) AS vehicles
    FROM traffic_data GROUP BY SUBSTR(recorded_at, 12, 2) ORDER BY hour`);
  const locations = await query(`
    SELECT l.name, COUNT(t.id) AS readings, AVG(t.vehicle_count) AS vehicles, AVG(t.avg_speed) AS speed, l.capacity
    FROM locations l JOIN traffic_data t ON t.location_id = l.id
    GROUP BY l.id, l.name, l.capacity ORDER BY vehicles DESC`);
  const [types] = await query('SELECT SUM(cars) AS cars, SUM(bikes) AS bikes, SUM(buses) AS buses, SUM(trucks) AS trucks FROM traffic_data');
  res.json({
    hourly: hourly.map((h) => ({ hour: h.hour, vehicles: Math.round(Number(h.vehicles)) })),
    locations: locations.map((l) => ({
      name: l.name, readings: Number(l.readings), vehicles: Math.round(Number(l.vehicles)),
      speed: Math.round(Number(l.speed)), level: congestion(Number(l.vehicles), l.capacity, Number(l.speed)),
    })),
    types: Object.fromEntries(Object.entries(types).map(([k, v]) => [k, Number(v) || 0])),
  });
}));

router.get('/predict', wrap(async (req, res) => {
  const location = await findLocation(req.query.location_id);
  const hour = Number(req.query.hour);
  const day = Number(req.query.day);
  if (!location || !Number.isInteger(hour) || hour < 0 || hour > 23 || !Number.isInteger(day) || day < 0 || day > 6) {
    return res.status(400).json({ error: 'Invalid location, hour or day' });
  }
  let ml;
  try {
    const r = await fetch(`${process.env.ML_URL}/predict?hour=${hour}&day=${day}&capacity=${location.capacity}`);
    if (!r.ok) throw new Error('ML error');
    ml = await r.json();
  } catch {
    return res.status(503).json({ error: 'ML service is not running (start ml-service/app.py)' });
  }
  res.json({ vehicles: ml.vehicles, level: congestion(ml.vehicles, location.capacity) });
}));

router.post('/gps', wrap(async (req, res) => {
  const lat = Number(req.body.lat), lng = Number(req.body.lng), speed = Number(req.body.speed) || 0;
  if (!(Math.abs(lat) <= 90 && Math.abs(lng) <= 180)) return res.status(400).json({ error: 'Invalid coordinates' });
  await query('INSERT INTO gps_logs (user_id, lat, lng, speed, recorded_at) VALUES (?,?,?,?,?)', [req.user.id, lat, lng, speed, stamp()]);
  res.status(201).json({ message: 'Saved' });
}));

router.get('/gps', wrap(async (req, res) => {
  res.json(await query('SELECT id, lat, lng, speed, recorded_at FROM gps_logs WHERE user_id = ? ORDER BY id DESC LIMIT 20', [req.user.id]));
}));

router.get('/notifications', wrap(async (req, res) => {
  res.json(await query('SELECT * FROM notifications ORDER BY id DESC LIMIT 50'));
}));

router.get('/report', wrap(async (req, res) => {
  const rows = await query(`
    SELECT t.recorded_at, l.name AS location, t.cars, t.bikes, t.buses, t.trucks, t.vehicle_count, t.avg_speed, l.capacity
    FROM traffic_data t JOIN locations l ON l.id = t.location_id ORDER BY t.id DESC`);
  const head = ['recorded_at', 'location', 'cars', 'bikes', 'buses', 'trucks', 'vehicle_count', 'avg_speed', 'congestion'];
  // Quote every cell and stop spreadsheet formulas from running
  const cell = (v) => {
    let s = String(v);
    if (/^[=+\-@]/.test(s)) s = `'${s}`;
    return `"${s.replace(/"/g, '""')}"`;
  };
  const lines = rows.map((r) => head.map((h) => cell(h === 'congestion' ? congestion(r.vehicle_count, r.capacity, r.avg_speed) : r[h])).join(','));
  res.type('text/csv').attachment('traffic-report.csv').send([head.join(','), ...lines].join('\n'));
}));

module.exports = router;
