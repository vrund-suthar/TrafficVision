import React, { useEffect, useMemo, useRef, useState } from 'react';
import { api } from '../api.js';
import { useApi } from '../ui.jsx';

const ANAND_CENTER = [22.5645, 72.9289];
const ANAND_ZOOM = 13;
const TOMTOM_KEY = (import.meta.env.VITE_TOMTOM_API_KEY || '').trim();

const MONITORED_ORDER = [
  'Anand - Vallabh Vidyanagar Main Road',
  'Ahmedabad - Vadodara Expressway NE-1',
  'NH-48 Chikhodra - Samarkha Highway Bypass',
  'Grid Chowkdi - Ganesh Chokdi - Station Arterial',
];

// Approximate road segment lengths (km) used only to compute travel time from DB avg_speed
const CORRIDOR_META = {
  'Anand - Vallabh Vidyanagar Main Road': { lengthKm: 3.8, freeSpeed: 52, region: 'Anand' },
  'Ahmedabad - Vadodara Expressway NE-1': { lengthKm: 12.5, freeSpeed: 85, region: 'Anand' },
  'NH-48 Chikhodra - Samarkha Highway Bypass': { lengthKm: 6.4, freeSpeed: 80, region: 'Anand' },
  'Grid Chowkdi - Ganesh Chokdi - Station Arterial': { lengthKm: 2.6, freeSpeed: 48, region: 'Anand' },
};

const VEHICLE_FILTERS = [
  { key: 'all', label: 'All Vehicles', short: 'All', color: '#38bdf8' },
  { key: 'cars', label: 'Car', short: 'Car', color: '#60a5fa' },
  { key: 'bikes', label: '2-Wheeler', short: '2-Whl', color: '#a78bfa' },
  { key: 'buses', label: 'Bus', short: 'Bus', color: '#34d399' },
  { key: 'trucks', label: 'Truck', short: 'Truck', color: '#fbbf24' },
  { key: 'emergency', label: 'Emergency', short: 'Emerg', color: '#f87171' },
];

const LOS_LEGEND = [
  { grade: 'A-B', label: 'Free Flow', color: '#10b981', hint: '< 40% cap, ≥ 30 km/h' },
  { grade: 'C', label: 'Moderate', color: '#eab308', hint: '40–59% cap or 22–29 km/h' },
  { grade: 'D', label: 'Heavy', color: '#f97316', hint: '60–74% cap or 15–21 km/h' },
  { grade: 'E-F', label: 'Severe', color: '#ef4444', hint: '≥ 75% cap or < 15 km/h' },
];

function getHcmLos(count, capacity, speed) {
  if (count == null || !capacity) return { grade: 'N/A', label: 'No data', color: '#64748b', ratio: 0 };
  const ratio = count / capacity;
  const spd = Number(speed);
  if (ratio >= 0.75 || (Number.isFinite(spd) && spd < 15)) {
    return { grade: 'E-F', label: 'Severe', color: '#ef4444', ratio };
  }
  if (ratio >= 0.60 || (Number.isFinite(spd) && spd < 22)) {
    return { grade: 'D', label: 'Heavy', color: '#f97316', ratio };
  }
  if (ratio >= 0.40 || (Number.isFinite(spd) && spd < 30)) {
    return { grade: 'C', label: 'Moderate', color: '#eab308', ratio };
  }
  return { grade: 'A-B', label: 'Free Flow', color: '#10b981', ratio };
}

function getVehicleCount(loc, filterKey) {
  if (!loc || loc.vehicle_count == null) return 0;
  if (filterKey === 'all') return Number(loc.vehicle_count) || 0;
  if (filterKey === 'emergency') return 0; // Not stored in current traffic_data schema
  return Number(loc[filterKey]) || 0;
}

function formatTravelTime(lengthKm, speedKmh) {
  const spd = Number(speedKmh);
  if (!Number.isFinite(spd) || spd <= 0) return '—';
  const mins = (lengthKm / spd) * 60;
  return mins < 1 ? '< 1 min' : `${mins.toFixed(1)} min`;
}

// Compute +15 min and +30 min forecasts strictly from DB hourly averages and recent readings
function estimateForecast(loc, records, hourly, minutesAhead) {
  if (!loc || loc.vehicle_count == null) return null;
  const currentCount = Number(loc.vehicle_count) || 0;
  const currentSpeed = Number(loc.avg_speed) || 0;
  const capacity = Number(loc.capacity) || 1;

  // Hourly ratio from DB analysis (current hour vs next hour)
  const nowHour = new Date().getHours();
  const nextHour = (nowHour + 1) % 24;
  const hourMap = new Map((hourly || []).map((h) => [Number(h.hour), Number(h.vehicles) || 0]));
  const hNow = hourMap.get(nowHour);
  const hNext = hourMap.get(nextHour);
  const hourlySlope = hNow > 0 && hNext > 0 ? Math.max(-0.25, Math.min(0.25, (hNext - hNow) / hNow)) : 0;

  // Recent trend from DB records for this specific location
  const locRows = (records || []).filter((r) => r.location_id === loc.id).slice(0, 3);
  let recentSlope = 0;
  if (locRows.length >= 2) {
    const newest = Number(locRows[0].vehicle_count) || 0;
    const prev = Number(locRows[1].vehicle_count) || 0;
    if (prev > 0) recentSlope = Math.max(-0.2, Math.min(0.2, (newest - prev) / prev));
  }

  const fraction = minutesAhead / 60;
  const deltaRatio = (hourlySlope * 0.7 + recentSlope * 0.3) * fraction;
  const predVehicles = Math.max(0, Math.round(currentCount * (1 + deltaRatio)));
  const predLoad = predVehicles / capacity;
  const curLoad = currentCount / capacity;
  const loadShift = predLoad - curLoad;
  const freeSpeed = CORRIDOR_META[loc.name]?.freeSpeed || Math.max(currentSpeed + 10, 55);
  const predSpeed = Math.max(8, Math.min(freeSpeed, Math.round(currentSpeed - loadShift * freeSpeed * 0.65)));

  return {
    minutesAhead,
    vehicles: predVehicles,
    speed: predSpeed,
    los: getHcmLos(predVehicles, capacity, predSpeed),
    trend: deltaRatio > 0.02 ? 'up' : deltaRatio < -0.02 ? 'down' : 'flat',
  };
}

function buildPopupElement(loc, filterKey) {
  const los = getHcmLos(loc.vehicle_count, loc.capacity, loc.avg_speed);
  const wrap = document.createElement('div');
  wrap.className = 'tv-popup';

  const title = document.createElement('div');
  title.className = 'tv-popup-title';
  title.textContent = loc.name;
  wrap.appendChild(title);

  const badge = document.createElement('span');
  badge.className = 'tv-popup-badge';
  badge.style.background = los.color;
  badge.textContent = `LOS ${los.grade} · ${los.label}`;
  wrap.appendChild(badge);

  const stats = document.createElement('div');
  stats.className = 'tv-popup-grid';
  const rows = [
    ['Speed', loc.avg_speed != null ? `${Math.round(loc.avg_speed)} km/h` : '—'],
    ['Total', loc.vehicle_count != null ? `${loc.vehicle_count} / ${loc.capacity}` : '—'],
    ['Cars / 2-Whl', loc.vehicle_count != null ? `${loc.cars} / ${loc.bikes}` : '—'],
    ['Bus / Truck', loc.vehicle_count != null ? `${loc.buses} / ${loc.trucks}` : '—'],
  ];
  if (filterKey !== 'all') {
    const fMeta = VEHICLE_FILTERS.find((f) => f.key === filterKey);
    rows.unshift([fMeta?.label || filterKey, `${getVehicleCount(loc, filterKey)} vehicles`]);
  }
  for (const [k, v] of rows) {
    const item = document.createElement('div');
    item.className = 'tv-popup-row';
    const kl = document.createElement('span');
    kl.textContent = k;
    const vl = document.createElement('b');
    vl.textContent = v;
    item.append(kl, vl);
    stats.appendChild(item);
  }
  wrap.appendChild(stats);

  if (loc.recorded_at) {
    const ts = document.createElement('div');
    ts.className = 'tv-popup-time';
    ts.textContent = `Updated: ${loc.recorded_at}`;
    wrap.appendChild(ts);
  }
  return wrap;
}

export default function LiveMap() {
  const locations = useApi('/locations', 10);
  const analysis = useApi('/analysis', 20);
  const records = useApi('/records', 20);
  const history = useApi('/gps');

  const [vehicleFilter, setVehicleFilter] = useState('all');
  const [liveTraffic, setLiveTraffic] = useState(Boolean(TOMTOM_KEY));
  const [showIncidents, setShowIncidents] = useState(false); // off by default
  const [trafficNotice, setTrafficNotice] = useState(
    TOMTOM_KEY ? '' : 'TomTom key not set (VITE_TOMTOM_API_KEY) — showing DB traffic markers.'
  );
  const [incidentNotice, setIncidentNotice] = useState('');
  const [tracking, setTracking] = useState(false);
  const [gpsMsg, setGpsMsg] = useState('');
  const [selectedId, setSelectedId] = useState(null);
  const [showGpsHistory, setShowGpsHistory] = useState(false);

  const boxRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef(null);
  const markerMapRef = useRef(new Map());
  const flowLayerRef = useRef(null);
  const incidentLayerRef = useRef(null);
  const gpsMarkerRef = useRef(null);
  const didInitialSelectRef = useRef(false);

  const allLocations = locations.data || [];

  // Separate requested Anand monitored corridors (in exact order) + other DB locations
  const { monitoredCorridors, otherLocations } = useMemo(() => {
    const monitored = [];
    const others = [];
    for (const name of MONITORED_ORDER) {
      const found = allLocations.find((l) => l.name === name);
      if (found) monitored.push(found);
    }
    const monitoredIds = new Set(monitored.map((m) => m.id));
    for (const l of allLocations) {
      if (!monitoredIds.has(l.id)) others.push(l);
    }
    return { monitoredCorridors: monitored, otherLocations: others };
  }, [allLocations]);

  // Select default corridor once DB locations load
  useEffect(() => {
    if (didInitialSelectRef.current || !allLocations.length) return;
    didInitialSelectRef.current = true;
    const def = monitoredCorridors[0] || allLocations[0];
    if (def) setSelectedId(def.id);
  }, [allLocations, monitoredCorridors]);

  const selectedLoc = useMemo(
    () => allLocations.find((l) => l.id === selectedId) || monitoredCorridors[0] || allLocations[0] || null,
    [allLocations, selectedId, monitoredCorridors]
  );

  // DB vehicle-type totals from /api/analysis
  const typeTotals = useMemo(() => {
    const t = analysis.data?.types || {};
    const cars = Number(t.cars) || 0;
    const bikes = Number(t.bikes) || 0;
    const buses = Number(t.buses) || 0;
    const trucks = Number(t.trucks) || 0;
    return {
      all: cars + bikes + buses + trucks,
      cars,
      bikes,
      buses,
      trucks,
      emergency: 0,
    };
  }, [analysis.data]);

  const forecast15 = useMemo(
    () => estimateForecast(selectedLoc, records.data, analysis.data?.hourly, 15),
    [selectedLoc, records.data, analysis.data]
  );
  const forecast30 = useMemo(
    () => estimateForecast(selectedLoc, records.data, analysis.data?.hourly, 30),
    [selectedLoc, records.data, analysis.data]
  );

  // Initialize Leaflet / OpenStreetMap with separate panes so TomTom tiles aren't dark-inverted
  useEffect(() => {
    if (!window.L) {
      setGpsMsg('Map library could not load. Check your internet connection.');
      return;
    }
    const map = window.L.map(boxRef.current, { zoomControl: false }).setView(ANAND_CENTER, ANAND_ZOOM);
    window.L.control.zoom({ position: 'bottomright' }).addTo(map);

    map.createPane('tomtomPane');
    map.getPane('tomtomPane').style.zIndex = 350;
    map.getPane('tomtomPane').style.pointerEvents = 'none';

    window.L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      className: 'tv-dark-osm',
      maxZoom: 19,
    }).addTo(map);

    markersRef.current = window.L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      markersRef.current = null;
      markerMapRef.current.clear();
      flowLayerRef.current = null;
      incidentLayerRef.current = null;
      gpsMarkerRef.current = null;
    };
  }, []);

  // TomTom Orbis Traffic Flow raster tile layer with safe fallback on missing key / 403
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.L) return;

    if (flowLayerRef.current) {
      map.removeLayer(flowLayerRef.current);
      flowLayerRef.current = null;
    }

    if (!liveTraffic) {
      setTrafficNotice(TOMTOM_KEY ? '' : 'TomTom key not set (VITE_TOMTOM_API_KEY) — showing DB traffic markers.');
      return;
    }
    if (!TOMTOM_KEY) {
      setTrafficNotice('Add VITE_TOMTOM_API_KEY in frontend/.env for TomTom live flow tiles.');
      return;
    }

    setTrafficNotice('');
    let errorCount = 0;
    const url = `https://api.tomtom.com/maps/orbis/traffic/flow/raster/tile/{z}/{x}/{y}?apiVersion=2&key=${encodeURIComponent(TOMTOM_KEY)}&style=dark&tileSize=256`;
    const layer = window.L.tileLayer(url, {
      pane: 'tomtomPane',
      opacity: 0.85,
      maxZoom: 20,
      attribution: '&copy; TomTom',
    });
    layer.on('tileerror', () => {
      errorCount += 1;
      if (errorCount >= 2 && flowLayerRef.current === layer) {
        map.removeLayer(layer);
        flowLayerRef.current = null;
        setLiveTraffic(false);
        setTrafficNotice('TomTom Flow tiles unavailable (invalid key/403). Falling back to DB markers.');
      }
    });
    layer.addTo(map);
    flowLayerRef.current = layer;

    return () => {
      if (mapRef.current && flowLayerRef.current === layer) {
        mapRef.current.removeLayer(layer);
        flowLayerRef.current = null;
      }
    };
  }, [liveTraffic]);

  // TomTom Orbis Traffic Incidents raster tile layer (OFF by default) with safe fallback
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !window.L) return;

    if (incidentLayerRef.current) {
      map.removeLayer(incidentLayerRef.current);
      incidentLayerRef.current = null;
    }

    if (!showIncidents) {
      setIncidentNotice('');
      return;
    }
    if (!TOMTOM_KEY) {
      setIncidentNotice('Add VITE_TOMTOM_API_KEY in frontend/.env for TomTom incident tiles.');
      return;
    }

    setIncidentNotice('');
    let errorCount = 0;
    const url = `https://api.tomtom.com/maps/orbis/traffic/tile/incidents/{z}/{x}/{y}.png?apiVersion=1&key=${encodeURIComponent(TOMTOM_KEY)}&style=dark`;
    const layer = window.L.tileLayer(url, {
      pane: 'tomtomPane',
      opacity: 0.92,
      maxZoom: 20,
      attribution: '&copy; TomTom',
    });
    layer.on('tileerror', () => {
      errorCount += 1;
      if (errorCount >= 2 && incidentLayerRef.current === layer) {
        map.removeLayer(layer);
        incidentLayerRef.current = null;
        setShowIncidents(false);
        setIncidentNotice('TomTom Incidents unavailable (invalid key/403).');
      }
    });
    layer.addTo(map);
    incidentLayerRef.current = layer;

    return () => {
      if (mapRef.current && incidentLayerRef.current === layer) {
        mapRef.current.removeLayer(layer);
        incidentLayerRef.current = null;
      }
    };
  }, [showIncidents]);

  // Render real DB location markers (NO fake/simulated moving vehicles)
  useEffect(() => {
    if (!mapRef.current || !markersRef.current || !window.L) return;
    markersRef.current.clearLayers();
    markerMapRef.current.clear();

    for (const loc of allLocations) {
      const los = getHcmLos(loc.vehicle_count, loc.capacity, loc.avg_speed);
      const filteredCount = getVehicleCount(loc, vehicleFilter);
      const isSelected = selectedLoc?.id === loc.id;
      const radius = vehicleFilter === 'emergency' ? 8 : Math.max(9, Math.min(18, 8 + Math.round(filteredCount / 35)));

      if (isSelected) {
        window.L.circleMarker([loc.lat, loc.lng], {
          radius: radius + 7,
          color: los.color,
          weight: 1.5,
          opacity: 0.65,
          fillColor: los.color,
          fillOpacity: 0.14,
          interactive: false,
        }).addTo(markersRef.current);
      }

      const marker = window.L.circleMarker([loc.lat, loc.lng], {
        radius,
        color: isSelected ? '#ffffff' : los.color,
        weight: isSelected ? 2.5 : 2,
        fillColor: los.color,
        fillOpacity: vehicleFilter === 'emergency' ? 0.25 : 0.78,
      });

      marker.bindPopup(buildPopupElement(loc, vehicleFilter), { className: 'tv-leaflet-popup' });
      marker.on('click', () => setSelectedId(loc.id));
      marker.addTo(markersRef.current);
      markerMapRef.current.set(loc.id, marker);
    }
  }, [allLocations, vehicleFilter, selectedLoc?.id]);

  // Real browser GPS tracking & POST /api/gps persistence (unchanged behavior)
  useEffect(() => {
    if (!tracking) return;
    if (!navigator.geolocation) {
      setGpsMsg('This browser has no GPS support');
      return;
    }
    let lastSaved = 0;
    const id = navigator.geolocation.watchPosition(
      async ({ coords }) => {
        const point = [coords.latitude, coords.longitude];
        if (mapRef.current) {
          if (!gpsMarkerRef.current) {
            gpsMarkerRef.current = window.L.marker(point)
              .bindPopup('Your live GPS position')
              .addTo(mapRef.current);
            mapRef.current.setView(point, 14);
          } else {
            gpsMarkerRef.current.setLatLng(point);
          }
        }
        if (Date.now() - lastSaved < 10000) return;
        lastSaved = Date.now();
        try {
          await api('/gps', { method: 'POST', body: { lat: point[0], lng: point[1], speed: (coords.speed || 0) * 3.6 } });
          history.reload();
          setGpsMsg('');
        } catch (e) {
          setGpsMsg(e.message);
        }
      },
      (e) => setGpsMsg(e.message),
      { enableHighAccuracy: true }
    );
    return () => navigator.geolocation.clearWatch(id);
  }, [tracking]);

  const focusAnand = () => {
    if (mapRef.current) mapRef.current.flyTo(ANAND_CENTER, ANAND_ZOOM, { duration: 0.8 });
  };

  const handleSelectCorridor = (loc) => {
    setSelectedId(loc.id);
    if (mapRef.current) {
      mapRef.current.flyTo([loc.lat, loc.lng], 15, { duration: 0.7 });
      setTimeout(() => {
        const m = markerMapRef.current.get(loc.id);
        if (m) m.openPopup();
      }, 300);
    }
  };

  const selectedLos = selectedLoc ? getHcmLos(selectedLoc.vehicle_count, selectedLoc.capacity, selectedLoc.avg_speed) : null;
  const selectedLength = selectedLoc ? CORRIDOR_META[selectedLoc.name]?.lengthKm || 3.5 : 3.5;
  const activeFilterMeta = VEHICLE_FILTERS.find((f) => f.key === vehicleFilter) || VEHICLE_FILTERS[0];
  const activeNotice = trafficNotice || incidentNotice || gpsMsg || locations.error;

  const renderCorridorRow = (loc) => {
    const los = getHcmLos(loc.vehicle_count, loc.capacity, loc.avg_speed);
    const active = selectedLoc?.id === loc.id;
    const count = getVehicleCount(loc, vehicleFilter);
    return (
      <button
        type="button"
        key={loc.id}
        className={`tv-corridor-item ${active ? 'active' : ''}`}
        onClick={() => handleSelectCorridor(loc)}
      >
        <span className="tv-dot" style={{ background: los.color }} />
        <span className="tv-corridor-info">
          <span className="tv-corridor-name">{loc.name}</span>
          <span className="tv-corridor-sub">
            {loc.avg_speed != null ? `${Math.round(loc.avg_speed)} km/h` : '—'}
            {' · '}
            {vehicleFilter === 'all' ? `${count} veh` : `${count} ${activeFilterMeta.short}`}
            {' · '}
            {loc.capacity > 0 && loc.vehicle_count != null ? `${Math.round((loc.vehicle_count / loc.capacity) * 100)}% cap` : 'No data'}
          </span>
        </span>
        <span className="tv-los-pill" style={{ background: `${los.color}22`, color: los.color, borderColor: `${los.color}66` }}>
          {los.grade}
        </span>
      </button>
    );
  };

  return (
    <div className="tv-map-page">
      {/* Left ~70%: Dark Leaflet / OpenStreetMap pane */}
      <section className="tv-map-pane">
        {/* Top Floating Controls */}
        <div className="tv-map-toolbar">
          <button type="button" className="tv-ctrl-btn primary" onClick={focusAnand}>
            Focus Anand
          </button>

          <select
            className="tv-ctrl-select"
            aria-label="Filter by vehicle type"
            value={vehicleFilter}
            onChange={(e) => setVehicleFilter(e.target.value)}
          >
            {VEHICLE_FILTERS.map((f) => (
              <option key={f.key} value={f.key}>{f.label}</option>
            ))}
          </select>

          <button
            type="button"
            className={`tv-ctrl-toggle ${liveTraffic && TOMTOM_KEY ? 'on-green' : liveTraffic ? 'on-warn' : ''}`}
            onClick={() => setLiveTraffic((v) => !v)}
            title={TOMTOM_KEY ? 'Toggle TomTom Orbis Traffic Flow tiles' : 'Requires VITE_TOMTOM_API_KEY in frontend/.env'}
          >
            <span className="tv-switch-dot" />
            Live Traffic
          </button>

          <button
            type="button"
            className={`tv-ctrl-toggle ${showIncidents && TOMTOM_KEY ? 'on-amber' : showIncidents ? 'on-warn' : ''}`}
            onClick={() => setShowIncidents((v) => !v)}
            title={TOMTOM_KEY ? 'Toggle TomTom Orbis Traffic Incidents tiles' : 'Requires VITE_TOMTOM_API_KEY in frontend/.env'}
          >
            <span className="tv-switch-dot" />
            Incidents
          </button>

          <button
            type="button"
            className={`tv-ctrl-toggle ${tracking ? 'on-blue' : ''}`}
            onClick={() => setTracking((v) => !v)}
          >
            <span className="tv-switch-dot" />
            {tracking ? 'GPS On' : 'Start GPS'}
          </button>
        </div>

        {activeNotice && (
          <div className="tv-map-notice" role="status">
            <span>{activeNotice}</span>
          </div>
        )}

        <div ref={boxRef} className="tv-leaflet-container" />

        {/* Bottom-left translucent HCM LOS legend + clickable DB vehicle filter counts */}
        <div className="tv-legend-card">
          <div className="tv-legend-head">
            <span>HCM Level of Service (LOS)</span>
            <small>Real DB Data</small>
          </div>
          <div className="tv-los-grid">
            {LOS_LEGEND.map((item) => (
              <div className="tv-los-row" key={item.grade} title={item.hint}>
                <span className="tv-los-swatch" style={{ background: item.color }} />
                <b>{item.grade}</b>
                <span>{item.label}</span>
              </div>
            ))}
          </div>

          <div className="tv-legend-divider" />

          <div className="tv-legend-head">
            <span>DB Vehicle Totals (click to filter)</span>
            {vehicleFilter === 'emergency' && <small className="tv-muted-warn">Not in schema</small>}
          </div>
          <div className="tv-type-chips">
            {VEHICLE_FILTERS.map((f) => {
              const active = vehicleFilter === f.key;
              return (
                <button
                  type="button"
                  key={f.key}
                  className={`tv-type-chip ${active ? 'active' : ''}`}
                  style={active ? { borderColor: f.color, background: `${f.color}22` } : undefined}
                  onClick={() => setVehicleFilter(f.key)}
                  title={f.key === 'emergency' ? 'Emergency vehicle counts are not tracked in traffic_data table' : `Filter map by ${f.label}`}
                >
                  <span className="tv-chip-dot" style={{ background: f.color }} />
                  <span>{f.short}</span>
                  <b>{(typeTotals[f.key] ?? 0).toLocaleString()}</b>
                </button>
              );
            })}
          </div>
        </div>
      </section>

      {/* Right ~30%: Dark Sidebar Panel */}
      <aside className="tv-sidebar">
        <div className="tv-panel-card">
          <div className="tv-card-eyebrow">
            <span>Selected Corridor</span>
            {selectedLos && (
              <span
                className="tv-los-pill"
                style={{ background: `${selectedLos.color}22`, color: selectedLos.color, borderColor: `${selectedLos.color}66` }}
              >
                LOS {selectedLos.grade} · {selectedLos.label}
              </span>
            )}
          </div>

          {!selectedLoc ? (
            <p className="tv-empty">Loading corridor data...</p>
          ) : (
            <>
              <h2 className="tv-selected-title">{selectedLoc.name}</h2>

              <div className="tv-kpi-grid">
                <div className="tv-kpi">
                  <span>Live Speed</span>
                  <b>{selectedLoc.avg_speed != null ? Math.round(selectedLoc.avg_speed) : '—'}<small> km/h</small></b>
                </div>
                <div className="tv-kpi">
                  <span>Travel Time <small>({selectedLength} km)</small></span>
                  <b>{formatTravelTime(selectedLength, selectedLoc.avg_speed)}</b>
                </div>
                <div className="tv-kpi">
                  <span>{activeFilterMeta.label}</span>
                  <b>
                    {getVehicleCount(selectedLoc, vehicleFilter)}
                    <small> / {selectedLoc.capacity}</small>
                  </b>
                </div>
                <div className="tv-kpi">
                  <span>Capacity Load</span>
                  <b style={{ color: selectedLos.color }}>
                    {selectedLoc.vehicle_count != null ? `${Math.round(selectedLos.ratio * 100)}%` : '—'}
                  </b>
                </div>
              </div>

              <div className="tv-forecast-box">
                <div className="tv-forecast-head">
                  <span>Congestion Forecast</span>
                  <span className="tv-est-tag">Estimated from DB</span>
                </div>
                <div className="tv-forecast-grid">
                  {[forecast15, forecast30].map((fc, idx) => (
                    <div className="tv-forecast-item" key={idx}>
                      <div className="tv-fc-top">
                        <span>+{fc ? fc.minutesAhead : idx === 0 ? 15 : 30} min</span>
                        {fc && (
                          <span
                            className="tv-los-pill sm"
                            style={{ background: `${fc.los.color}22`, color: fc.los.color, borderColor: `${fc.los.color}66` }}
                          >
                            {fc.los.grade}
                          </span>
                        )}
                      </div>
                      {fc ? (
                        <div className="tv-fc-stats">
                          <b>{fc.speed} km/h</b>
                          <span>{fc.vehicles} veh {fc.trend === 'up' ? '↑' : fc.trend === 'down' ? '↓' : '→'}</span>
                        </div>
                      ) : (
                        <span className="tv-empty">No DB history</span>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {selectedLoc.recorded_at && (
                <div className="tv-updated">Last DB reading: {selectedLoc.recorded_at}</div>
              )}
            </>
          )}
        </div>

        <div className="tv-panel-card tv-corridors-card">
          <div className="tv-card-eyebrow">
            <span>Monitored Corridors</span>
            <span className="tv-count-badge">{allLocations.length} DB</span>
          </div>

          <div className="tv-corridor-list">
            {monitoredCorridors.length > 0 && (
              <>
                <div className="tv-group-label">Anand Region</div>
                {monitoredCorridors.map(renderCorridorRow)}
              </>
            )}

            {otherLocations.length > 0 && (
              <>
                <div className="tv-group-label">Other DB Locations</div>
                {otherLocations.map(renderCorridorRow)}
              </>
            )}

            {allLocations.length === 0 && <p className="tv-empty">No locations found in database.</p>}
          </div>
        </div>

        <div className="tv-panel-card tv-gps-card">
          <button
            type="button"
            className="tv-gps-toggle-btn"
            onClick={() => setShowGpsHistory((v) => !v)}
          >
            <span>My GPS History ({(history.data || []).length})</span>
            <span>{showGpsHistory ? '▲' : '▼'}</span>
          </button>
          {showGpsHistory && (
            <div className="tv-gps-list">
              {(history.data || []).length === 0 ? (
                <p className="tv-empty">No GPS logs yet. Click &ldquo;Start GPS&rdquo; above.</p>
              ) : (
                (history.data || []).slice(0, 8).map((g) => (
                  <div className="tv-gps-row" key={g.id}>
                    <span>{g.recorded_at.slice(11, 19)}</span>
                    <span>{g.lat.toFixed(4)}, {g.lng.toFixed(4)}</span>
                    <b>{Math.round(g.speed)} km/h</b>
                  </div>
                ))
              )}
            </div>
          )}
        </div>
      </aside>
    </div>
  );
}
