import React, { useState } from 'react';
import { api } from '../api.js';
import { useApi, Badge } from '../ui.jsx';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function Prediction() {
  const { data } = useApi('/locations');
  const [form, setForm] = useState({ location_id: '', day: new Date().getDay(), hour: 9 });
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const set = (k) => (e) => { setForm({ ...form, [k]: e.target.value }); setResult(null); };

  const submit = async (e) => {
    e.preventDefault();
    try {
      setResult(await api(`/predict?${new URLSearchParams(form)}`));
      setError('');
    } catch (err) { setError(err.message); setResult(null); }
  };

  return (
    <>
      <form className="card row" onSubmit={submit}>
        <select value={form.location_id} onChange={set('location_id')} required>
          <option value="">Select location</option>
          {(data || []).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
        </select>
        <select value={form.day} onChange={set('day')}>{DAYS.map((d, i) => <option key={d} value={i}>{d}</option>)}</select>
        <select value={form.hour} onChange={set('hour')}>{[...Array(24).keys()].map((h) => <option key={h} value={h}>{h}:00</option>)}</select>
        <button>Predict</button>
      </form>
      {error && <p className="msg">{error}</p>}
      {result && <div className="card stat"><span>Predicted vehicles</span><b>{result.vehicles}</b><Badge level={result.level} /></div>}
    </>
  );
}
