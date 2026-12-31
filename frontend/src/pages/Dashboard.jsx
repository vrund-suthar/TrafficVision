import React from 'react';
import { useApi, Table, Badge, Bars } from '../ui.jsx';

export default function Dashboard() {
  const { data, error } = useApi('/locations', 10);
  if (error) return <p className="msg">{error}</p>;
  if (!data) return <p>Loading...</p>;
  const active = data.filter((l) => l.level !== 'No data');
  const total = active.reduce((s, l) => s + l.vehicle_count, 0);
  const speed = active.length ? Math.round(active.reduce((s, l) => s + l.avg_speed, 0) / active.length) : 0;
  const cards = [['Locations', data.length], ['Vehicles now', total], ['Avg speed (km/h)', speed], ['High congestion', active.filter((l) => l.level === 'High').length]];
  return (
    <>
      <div className="grid">{cards.map(([k, v]) => <div className="card stat" key={k}><span>{k}</span><b>{v}</b></div>)}</div>
      <div className="card"><h3>Vehicles by location</h3><Bars items={active.map((l) => ({ label: l.name, value: l.vehicle_count }))} /></div>
      <div className="card">
        <h3>Current status</h3>
        <Table head={['Location', 'Vehicles', 'Speed', 'Congestion', 'Updated']}
          rows={data.map((l) => [l.name, l.vehicle_count ?? '-', l.avg_speed ?? '-', <Badge level={l.level} />, l.recorded_at ?? '-'])} />
      </div>
    </>
  );
}
