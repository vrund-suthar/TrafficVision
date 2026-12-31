import React, { useState } from 'react';
import { api } from '../api.js';
import { useApi, Table } from '../ui.jsx';

const FIELDS = [['cars', 'Cars'], ['bikes', 'Bikes'], ['buses', 'Buses'], ['trucks', 'Trucks'], ['avg_speed', 'Avg speed (km/h)']];
const EMPTY = { location_id: '', cars: '', bikes: '', buses: '', trucks: '', avg_speed: '' };

export default function DataEntry({ user }) {
  const locations = useApi('/locations');
  const records = useApi('/records');
  const [form, setForm] = useState(EMPTY);
  const [msg, setMsg] = useState('');

  const run = async (fn) => {
    try { setMsg(await fn()); records.reload(); } catch (e) { setMsg(e.message); }
  };
  const submit = (e) => {
    e.preventDefault();
    run(async () => {
      const r = await api('/records', { method: 'POST', body: form });
      setForm(EMPTY);
      return `Saved: ${r.vehicle_count} vehicles, ${r.level} congestion`;
    });
  };

  return (
    <>
      <form className="card row" onSubmit={submit}>
        <select value={form.location_id} onChange={(e) => setForm({ ...form, location_id: e.target.value })} required>
          <option value="">Select location</option>
          {(locations.data || []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        {FIELDS.map(([k, label]) => (
          <input key={k} type="number" min="0" max={k === 'avg_speed' ? 200 : undefined} step={k === 'avg_speed' ? 'any' : '1'} placeholder={label} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} required />
        ))}
        <button>Add record</button>
        {user.role === 'admin' && (
          <button type="button" onClick={() => run(async () => `Added ${(await api('/simulate', { method: 'POST' })).added} demo readings`)}>Simulate data</button>
        )}
      </form>
      {(msg || records.error) && <p className="msg">{msg || records.error}</p>}
      <div className="card">
        <Table head={['Time', 'Location', 'Cars', 'Bikes', 'Buses', 'Trucks', 'Total', 'Speed', '']}
          rows={(records.data || []).map((r) => [r.recorded_at, r.location, r.cars, r.bikes, r.buses, r.trucks, r.vehicle_count, r.avg_speed,
            user.role === 'admin' && <button onClick={() => run(async () => (await api(`/records/${r.id}`, { method: 'DELETE' })).message)}>Delete</button>])} />
      </div>
    </>
  );
}
