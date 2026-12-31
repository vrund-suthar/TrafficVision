import React, { useState } from 'react';
import { api } from '../api.js';
import { useApi, Table, Badge } from '../ui.jsx';

export default function Reports({ user }) {
  const notes = useApi('/notifications', 10);
  const [form, setForm] = useState({ title: '', message: '' });
  const [msg, setMsg] = useState('');

  const run = async (fn) => {
    try { await fn(); setMsg(''); notes.reload(); } catch (e) { setMsg(e.message); }
  };
  const download = () => run(async () => {
    const csv = await api('/report');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv' }));
    a.download = 'traffic-report.csv';
    a.click();
    URL.revokeObjectURL(a.href);
  });
  const send = (e) => {
    e.preventDefault();
    run(async () => {
      await api('/admin/notifications', { method: 'POST', body: form });
      setForm({ title: '', message: '' });
    });
  };

  return (
    <>
      <div className="card"><button onClick={download}>Download CSV report</button> <button onClick={() => window.print()}>Print page</button></div>
      {user.role === 'admin' && (
        <form className="card row" onSubmit={send}>
          <input placeholder="Title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          <input placeholder="Message" value={form.message} onChange={(e) => setForm({ ...form, message: e.target.value })} required />
          <button>Send notification</button>
        </form>
      )}
      {(msg || notes.error) && <p className="msg">{msg || notes.error}</p>}
      <div className="card">
        <h3>Notifications</h3>
        <Table head={['Time', 'Level', 'Title', 'Message', '']}
          rows={(notes.data || []).map((n) => [n.created_at, <Badge level={n.level} />, n.title, n.message,
            user.role === 'admin' && <button onClick={() => run(() => api(`/admin/notifications/${n.id}`, { method: 'DELETE' }))}>Delete</button>])} />
      </div>
    </>
  );
}
