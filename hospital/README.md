# QueueLess Hospital Management — Integrated Evaluation Build

Includes the original hospital website and role dashboards, MongoDB/JWT authentication, admin data sections, patient booking + live queue backend, and a React patient portal.

## Run (Windows)
1. Install Node.js 18+ and MongoDB Community Server (or configure Atlas).
2. In this folder run:
   ```powershell
   copy .env.example .env
   npm install
   npm run build
   npm start
   ```
3. Open http://localhost:3000. Keep MongoDB and the terminal running.

Set `MONGO_URI` in `.env`; local default: `mongodb://127.0.0.1:27017/queueless_hospital`. The hospital login and appointment portal share this database.

## URLs
- Home: http://localhost:3000/
- React portal: http://localhost:3000/portal
- Admin login: http://localhost:3000/admin/admin-login.html
- Admin dashboard: http://localhost:3000/admin/QueueLess_Admin_Panel/admin-dashboard.html
- Doctor dashboard: http://localhost:3000/doctor-dashboard.html
- Patient reception: http://localhost:3000/reception.html
- Appointment booking: http://localhost:3000/book-appointment.html
- Live queue: http://localhost:3000/live-queue.html
- Health: http://localhost:3000/api/health

## Demo accounts
Admin: `admin@medicare.com` / `admin123`
Optional demo doctor: `doctor@medicare.com` / `doctor123` (doctors can also create their own accounts from `/doctor-login.html`).
Patients register on the homepage or React portal. Change demo credentials in `.env` before evaluation.

## React development
`npm run dev:client` starts Vite; `npm run build` creates the production portal in `dist/`. Run `npm start` to serve it.

## Tests and API
`npm test` runs the included booking/queue logic tests. APIs include `/api/auth/*`, `/api/store`, `/api/uploads`, `/api/appointments`, `/api/queue`, `/api/doctors`, `/api/departments`, `/api/availability`, and `/api/pharmacy`. Queue advancement now requires an admin or doctor session.

## Notes
MongoDB must be running/reachable for persistent data, login, bookings and queue state. `.env` contains secrets; do not share it. Use a strong 32+ character `JWT_SECRET` for deployment.


## Virtual Hospital and connected patient services

The homepage's **Virtual Hospital** entry opens `virtual-hospital.html`, which links to the React patient portal, appointment booking, live queue, doctor login and admin login.

Build the React portal before starting the production server:

```bash
npm install
npm run build
npm start
```

The portal stores patient appointments, profile-photo metadata, medicines and pharmacy orders in MongoDB. Patient profile photos are uploaded with Multer to `uploads/profiles/`. Pharmacy demo catalogue entries are inserted on first server startup. Doctors can create accounts from `/doctor-login.html`. Doctor registrations are stored as `doctor` users and linked to the doctor directory. New patient bookings store the doctor's account ID and email in the same MongoDB Appointment collection; the doctor dashboard filters by that account identity. When a doctor account is registered (or the demo doctor is initialized), older unlinked bookings for the same doctor name and department are migrated to that account. The dashboard then filters strictly by doctor account ID/email.

Set `MONGO_URI` and a stable `JWT_SECRET` (at least 32 characters) in `.env` before running. MongoDB must be available. Profile photos accept JPG, PNG and WEBP up to 3 MB.


### Doctor account setup

Open `http://localhost:3000/doctor-login.html`, choose **Create doctor account**, and enter the doctor's name, email, phone, department and password (minimum 8 characters). The registered doctor is added to the patient appointment booking list. The doctor can then sign in on the same page using that email and password. From Virtual Hospital, use **Doctor sign in**.


## Doctor, patient and pharmacy integration
- Patient accounts can book appointments against a selected doctor. The doctor dashboard now lists appointments assigned to the signed-in doctor and shows patient name, phone, email, department, priority, date and time.
- Admin Care Team doctor records are stored in MongoDB through `/api/doctors/manage`. Admin edits update the linked doctor login profile and the linked appointments; the doctor dashboard reads the updated profile from `/api/doctors/mine`.
- The pharmacy API supports medicine listing, patient-only order placement and the patient's order history (`GET /api/pharmacy/medicines`, `POST /api/pharmacy/orders`, `GET /api/pharmacy/orders/mine`). The existing virtual hospital pharmacy UI can use these endpoints.
- Doctor dashboard and admin Care Team pages require their respective authenticated roles. Use the existing setup instructions below to run the project.
