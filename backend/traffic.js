const { query, stamp } = require('./db');

function congestion(count, capacity, speed) {
  const ratio = count / capacity;
  if (ratio >= 0.7 || (speed !== undefined && speed < 15)) return 'High';
  if (ratio >= 0.4 || (speed !== undefined && speed < 30)) return 'Medium';
  return 'Low';
}

// Saves one reading and raises an alert when congestion is High
async function addReading(location, r) {
  const total = r.cars + r.bikes + r.buses + r.trucks;
  await query(
    'INSERT INTO traffic_data (location_id, cars, bikes, buses, trucks, vehicle_count, avg_speed, recorded_at) VALUES (?,?,?,?,?,?,?,?)',
    [location.id, r.cars, r.bikes, r.buses, r.trucks, total, r.avg_speed, stamp()]
  );
  const level = congestion(total, location.capacity, r.avg_speed);
  if (level === 'High') {
    const title = `High congestion: ${location.name}`;
    const since = stamp(new Date(Date.now() - 30 * 60000));
    const recent = await query('SELECT id FROM notifications WHERE title = ? AND created_at > ?', [title, since]);
    if (!recent.length) {
      await query('INSERT INTO notifications (title, message, level, created_at) VALUES (?,?,?,?)',
        [title, `${total} vehicles, average speed ${r.avg_speed} km/h`, 'High', stamp()]);
    }
  }
  return { vehicle_count: total, level };
}

module.exports = { congestion, addReading };
