import React, { useState } from 'react';
import { api } from '../api.js';

const FEATURES = [
  {
    title: 'Live Corridor Map',
    desc: 'Interactive OpenStreetMap with HCM Level of Service and browser GPS tracking.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M12 21s-6-5.3-6-10a6 6 0 1 1 12 0c0 4.7-6 10-6 10z" />
        <circle cx="12" cy="11" r="2.2" />
      </svg>
    ),
  },
  {
    title: 'ML Congestion Forecast',
    desc: 'Random Forest traffic predictions and hourly corridor analytics from DB history.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M17 7h4v4" />
      </svg>
    ),
  },
  {
    title: 'Alerts & CSV Reports',
    desc: 'Automatic High-congestion notifications, admin tools, and one-click CSV exports.',
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
        <path d="M13.73 21a2 2 0 0 1-3.46 0" />
      </svg>
    ),
  },
];

export default function Login({ onLogin }) {
  const [register, setRegister] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [notice, setNotice] = useState(null); // { type: 'success' | 'error', text: string }

  const set = (k) => (e) => {
    setForm((prev) => ({ ...prev, [k]: e.target.value }));
    if (notice) setNotice(null);
  };

  const switchMode = (toRegister) => {
    setRegister(toRegister);
    setNotice(null);
  };

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setNotice(null);
    try {
      if (register) {
        await api('/auth/register', { method: 'POST', body: form });
        setRegister(false);
        setForm((prev) => ({ ...prev, password: '' }));
        setNotice({ type: 'success', text: 'Account created! Please sign in with your email and password.' });
      } else {
        onLogin(await api('/auth/login', { method: 'POST', body: form }));
      }
    } catch (err) {
      setNotice({ type: 'error', text: err.message });
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="tv-auth-shell">
      <div className="tv-auth-grid-bg" aria-hidden="true" />
      <div className="tv-auth-glow tv-auth-glow-1" aria-hidden="true" />
      <div className="tv-auth-glow tv-auth-glow-2" aria-hidden="true" />

      <div className="tv-auth-container">
        {/* Left Hero / Brand Panel */}
        <section className="tv-auth-hero">
          <div className="tv-auth-brand">
            <div className="tv-auth-logo" aria-hidden="true">
              <svg viewBox="0 0 28 28" fill="none">
                <rect x="7" y="2" width="14" height="24" rx="7" stroke="currentColor" strokeWidth="2" />
                <circle cx="14" cy="8.5" r="2.3" fill="#ef4444" />
                <circle cx="14" cy="14" r="2.3" fill="#f59e0b" />
                <circle cx="14" cy="19.5" r="2.3" fill="#10b981" />
              </svg>
            </div>
            <div>
              <div className="tv-auth-brand-name">TrafficVision</div>
              <div className="tv-auth-brand-tag">Smart Urban Mobility Platform</div>
            </div>
          </div>

          <h1 className="tv-auth-headline">
            Real-time corridor intelligence for <span>smarter roads.</span>
          </h1>
          <p className="tv-auth-subtitle">
            Monitor Anand &amp; Ahmedabad traffic junctions, track GPS telemetry, analyze vehicle flow, and forecast congestion from a unified control center.
          </p>

          <div className="tv-auth-features">
            {FEATURES.map((f) => (
              <div className="tv-auth-feature" key={f.title}>
                <div className="tv-auth-feature-icon">{f.icon}</div>
                <div>
                  <h3>{f.title}</h3>
                  <p>{f.desc}</p>
                </div>
              </div>
            ))}
          </div>

          <div className="tv-auth-status">
            <span className="tv-auth-pulse" />
            <span>React + Express + MySQL + scikit-learn ML Stack</span>
          </div>
        </section>

        {/* Right Auth Card */}
        <section className="tv-auth-card-wrap">
          <form className="tv-auth-card" onSubmit={submit}>
            <div className="tv-auth-tabs" role="tablist" aria-label="Authentication mode">
              <button
                type="button"
                role="tab"
                aria-selected={!register}
                className={!register ? 'active' : ''}
                onClick={() => switchMode(false)}
              >
                Sign In
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={register}
                className={register ? 'active' : ''}
                onClick={() => switchMode(true)}
              >
                Register
              </button>
            </div>

            <div className="tv-auth-form-head">
              <h2>{register ? 'Create your account' : 'Welcome back'}</h2>
              <p>
                {register
                  ? 'Register to access live traffic maps, analytics, and predictions.'
                  : 'Sign in to open your TrafficVision dashboard.'}
              </p>
            </div>

            {notice && (
              <div className={`tv-auth-alert ${notice.type}`} role="alert">
                {notice.text}
              </div>
            )}

            <div className="tv-auth-fields">
              {register && (
                <label className="tv-auth-field">
                  <span>Full Name</span>
                  <div className="tv-auth-input-wrap">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                      <circle cx="12" cy="7" r="4" />
                    </svg>
                    <input
                      type="text"
                      placeholder="Enter your name"
                      autoComplete="name"
                      value={form.name}
                      onChange={set('name')}
                      required
                    />
                  </div>
                </label>
              )}

              <label className="tv-auth-field">
                <span>Email Address</span>
                <div className="tv-auth-input-wrap">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="3" y="5" width="18" height="14" rx="2" />
                    <path d="m3 7 9 6 9-6" />
                  </svg>
                  <input
                    type="email"
                    placeholder="you@example.com"
                    autoComplete="email"
                    value={form.email}
                    onChange={set('email')}
                    required
                  />
                </div>
              </label>

              <label className="tv-auth-field">
                <span>Password</span>
                <div className="tv-auth-input-wrap">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                    <rect x="4" y="11" width="16" height="10" rx="2" />
                    <path d="M8 11V7a4 4 0 0 1 8 0v4" />
                  </svg>
                  <input
                    type={showPassword ? 'text' : 'password'}
                    placeholder={register ? 'At least 6 characters' : 'Enter your password'}
                    autoComplete={register ? 'new-password' : 'current-password'}
                    value={form.password}
                    onChange={set('password')}
                    minLength={6}
                    required
                  />
                  <button
                    type="button"
                    className="tv-auth-eye"
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((v) => !v)}
                  >
                    {showPassword ? 'Hide' : 'Show'}
                  </button>
                </div>
              </label>
            </div>

            <button className="tv-auth-submit" type="submit" disabled={loading}>
              {loading ? (register ? 'Creating account...' : 'Signing in...') : register ? 'Create Account' : 'Sign In'}
            </button>

            <div className="tv-auth-switch-hint">
              {register ? 'Already have an account?' : 'New to TrafficVision?'}{' '}
              <button type="button" onClick={() => switchMode(!register)}>
                {register ? 'Sign in' : 'Create an account'}
              </button>
            </div>
          </form>
        </section>
      </div>
    </div>
  );
}
