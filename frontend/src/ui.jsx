import React, { useCallback, useEffect, useState } from 'react';
import { api } from './api.js';

// Loads data from the API; pass seconds to refresh automatically
export function useApi(path, seconds) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const reload = useCallback(() => {
    api(path).then((d) => { setData(d); setError(''); }).catch((e) => setError(e.message));
  }, [path]);
  useEffect(() => {
    reload();
    if (!seconds) return;
    const id = setInterval(reload, seconds * 1000);
    return () => clearInterval(id);
  }, [reload, seconds]);
  return { data, error, reload };
}

export const Badge = ({ level }) => <span className={`badge ${level.replace(' ', '')}`}>{level}</span>;

export function Table({ head, rows }) {
  return (
    <div className="scroll">
      <table>
        <thead><tr>{head.map((h) => <th key={h}>{h}</th>)}</tr></thead>
        <tbody>
          {rows.length === 0 && <tr><td colSpan={head.length}>No data yet</td></tr>}
          {rows.map((r, i) => <tr key={i}>{r.map((c, j) => <td key={j}>{c}</td>)}</tr>)}
        </tbody>
      </table>
    </div>
  );
}

export function Bars({ items }) {
  const max = Math.max(1, ...items.map((i) => i.value));
  return (
    <div className="bars">
      {items.map((i) => (
        <div className="bar-row" key={i.label}>
          <span>{i.label}</span>
          <div><div className="bar" style={{ width: `${(i.value / max) * 100}%` }} /></div>
          <b>{i.value}</b>
        </div>
      ))}
    </div>
  );
}
