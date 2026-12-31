import React, { useState } from 'react';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import LiveMap from './pages/LiveMap.jsx';
import DataEntry from './pages/DataEntry.jsx';
import Analysis from './pages/Analysis.jsx';
import Prediction from './pages/Prediction.jsx';
import Reports from './pages/Reports.jsx';
import Admin from './pages/Admin.jsx';

const PAGES = { Dashboard, 'Live Map': LiveMap, 'Traffic Data': DataEntry, Analysis, Prediction, 'Reports & Alerts': Reports, Admin };

export default function App() {
  const [user, setUser] = useState(() => JSON.parse(sessionStorage.getItem('user') || 'null'));
  const [page, setPage] = useState('Dashboard');

  const login = ({ token, user }) => {
    sessionStorage.setItem('token', token);
    sessionStorage.setItem('user', JSON.stringify(user));
    setPage('Dashboard');
    setUser(user);
  };
  const logout = () => { sessionStorage.clear(); setUser(null); };

  if (!user) return <Login onLogin={login} />;
  const Page = PAGES[page];
  return (
    <div className="layout">
      <nav>
        <h2>TrafficVision</h2>
        {Object.keys(PAGES).filter((p) => p !== 'Admin' || user.role === 'admin').map((p) => (
          <button key={p} className={p === page ? 'active' : ''} onClick={() => setPage(p)}>{p}</button>
        ))}
        <p>{user.name} ({user.role})</p>
        <button onClick={logout}>Logout</button>
      </nav>
      <main><h1>{page}</h1><Page user={user} /></main>
    </div>
  );
}
