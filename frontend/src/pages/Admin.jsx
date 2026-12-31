import React, { useState } from 'react';
import { api } from '../api.js';
import { useApi, Table } from '../ui.jsx';

const EMPTY = { name: '', lat: '', lng: '', capacity: '' };

export default function Admin({ user }) {
  const users = useApi('/admin/users');
  const locations = useApi('/locations');
  const [form, setForm] = useState(EMPTY);
  const [msg, setMsg] = useState('');

  const run = async (path, method, body) => {
    try {
      const r = await api(path, { method, body });
      setMsg(r.message);
      users.reload();
      locations.reload();
      return true;
    } catch (e) { setMsg(e.message); return false; }
  };
  const add = async (e) => {
    e.preventDefault();
    if (await run('/admin/locations', 'POST', form)) setForm(EMPTY);
  };

  return (
    <>
      {msg && <p className="msg">{msg}</p>}
      <div className="card">
        <h3>Users</h3>
        <Table head={['Name', 'Email', 'Role', 'Actions']}
          rows={(users.data || []).map((u) => [u.name, u.email, u.role, u.id !== user.id && (
            <>
              <button onClick={() => run(`/admin/users/${u.id}/role`, 'PUT', { role: u.role === 'admin' ? 'user' : 'admin' })}>Make {u.role === 'admin' ? 'user' : 'admin'}</button>{' '}
              <button onClick={() => window.confirm(`Delete ${u.name}?`) && run(`/admin/users/${u.id}`, 'DELETE')}>Delete</button>
            </>
          )])} />
      </div>
      <form className="card row" onSubmit={add}>
        {[['name', 'Location name', 'text', {}], ['lat', 'Latitude', 'number', { step: 'any', min: -90, max: 90 }], ['lng', 'Longitude', 'number', { step: 'any', min: -180, max: 180 }], ['capacity', 'Capacity (vehicles)', 'number', { step: 1, min: 1 }]].map(([k, label, type, extra]) => (
          <input key={k} type={type} {...extra} placeholder={label} value={form[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} required />
        ))}
        <button>Add location</button>
      </form>
      <div className="card">
        <h3>Locations</h3>
        <Table head={['Name', 'Latitude', 'Longitude', 'Capacity', '']}
          rows={(locations.data || []).map((l) => [l.name, l.lat, l.lng, l.capacity,
            <button onClick={() => window.confirm(`Delete ${l.name} and its records?`) && run(`/admin/locations/${l.id}`, 'DELETE')}>Delete</button>])} />
      </div>
    </>
  );
}
