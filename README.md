# TrafficVision – Smart Traffic Monitoring & Analysis

React.js (frontend) + Node.js/Express (API) + Python/Flask/scikit-learn (ML) + MySQL.

## Jaruri software
Node.js 20.6+, Python 3.10+, MySQL 8, VS Code

## Run karva na steps (VS Code terminal)

1. MySQL server chalu karo.
2. Backend:
       cd backend
       npm install
       copy .env.example .env        (Mac/Linux: cp .env.example .env)
   `.env` ma `DB_PASSWORD`, `JWT_SECRET`, `ADMIN_PASSWORD` badlo, pachhi:
       npm run setup                 (ek j var: database, tables, admin, sample data)
       npm start
3. ML service (navu terminal):
       cd ml-service
       pip install -r requirements.txt
       python app.py
4. Frontend (navu terminal):
       cd frontend
       npm install
       npm run dev
5. Browser ma http://localhost:5173 kholo. Admin login = `.env` wala ADMIN_EMAIL ane ADMIN_PASSWORD.

Install thai gaya pachhi: VS Code > Terminal > Run Task > "Start TrafficVision".

## Modules
| Module | Kya chhe |
|---|---|
| Registration & Login | backend/routes/auth.js, pages/Login.jsx |
| Admin Management | backend/routes/admin.js, pages/Admin.jsx |
| GPS Location Tracking | pages/LiveMap.jsx, /api/gps |
| Live Map | pages/LiveMap.jsx (Leaflet + OpenStreetMap, internet joiye) |
| Traffic Data Collection / Vehicle Count | pages/DataEntry.jsx, /api/records |
| Congestion Analysis | backend/traffic.js, pages/Analysis.jsx |
| ML Prediction | ml-service/app.py, pages/Prediction.jsx |
| Dashboard | pages/Dashboard.jsx |
| Reports & Notifications | pages/Reports.jsx |

## Congestion rule
High: capacity na 70% ke vadhu, athva speed 15 km/h thi ochhi.
Medium: 40% ke vadhu, athva speed 30 km/h thi ochhi. Baki Low.

## Database tables
users, locations, traffic_data, gps_logs, notifications (database/schema.sql)

## Dhyan ma rakho
- Sample traffic data ane ML training data banavati (synthetic) chhe, real nathi. Report/viva ma e spasht lakho.
- GPS tamara browser mathi ave chhe; location permission aapvi pade.
- Aa college/demo project chhe. Production mate HTTPS ane login rate limit umero.
