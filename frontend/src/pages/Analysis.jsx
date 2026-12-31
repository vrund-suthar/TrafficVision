import React from 'react';
import { useApi, Table, Badge, Bars } from '../ui.jsx';

export default function Analysis() {
  const { data, error } = useApi('/analysis');
  if (error) return <p className="msg">{error}</p>;
  if (!data) return <p>Loading...</p>;
  return (
    <>
      <div className="card"><h3>Average vehicles by hour of day</h3><Bars items={data.hourly.map((h) => ({ label: `${h.hour}:00`, value: h.vehicles }))} /></div>
      <div className="card"><h3>Total vehicles by type</h3><Bars items={Object.entries(data.types).map(([label, value]) => ({ label, value }))} /></div>
      <div className="card">
        <h3>Congestion analysis</h3>
        <Table head={['Location', 'Readings', 'Avg vehicles', 'Avg speed', 'Congestion']}
          rows={data.locations.map((l) => [l.name, l.readings, l.vehicles, l.speed, <Badge level={l.level} />])} />
      </div>
    </>
  );
}
