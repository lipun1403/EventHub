# EventHub — Event Ticket Booking System

A full-stack Event Ticket Booking System built with **Express.js**, **MongoDB (Mongoose)**, **React**, and **Tailwind CSS**, with a modular backend structure (`asyncHandler`, `ApiError`, `ApiResponse` utilities, Mongoose models with bcrypt/JWT methods, and separate controllers, routes, and middlewares).

## Features

### Backend API (Express + Mongoose)
- **Authentication (`POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me`)**
  - Password hashing with `bcrypt` in Mongoose `pre("save")` hook.
  - JWT access/refresh tokens via HTTP-only cookies and `Authorization: Bearer <token>`.
- **Events (`POST /api/events`, `GET /api/events`, `GET /api/events/search`, `PUT /api/events/:id`, `DELETE /api/events/:id`, `POST /api/events/:id/add-seats`)**
  - Protected routes with `verifyJWT` and role-based `verifyAdmin` guard.
  - Unique uppercase `eventCode` enforcement (HTTP `409 Conflict` on duplicates).
  - Multi-criteria search by `name`, `venue`, `category`, date range (`startDate`/`endDate`), and price range (`minPrice`/`maxPrice`).
- **Bookings (`POST /api/events/:id/book`, `GET /api/bookings/me`, `POST /api/bookings/:id/cancel`)**
  - Atomic conditional seat decrement (`$inc`) prevents overselling.
  - Enforces whole-number ticket counts (`>= 1` and `<= seatsAvailable`), rejects past events, and snapshots `totalPrice` at booking time.
  - Owner-only cancellation before event start restores seats atomically and prevents double cancellation.

### Frontend SPA (React + Tailwind CSS + Vite)
- Login and registration views (with quick-fill buttons for seeded demo accounts).
- Upcoming Events dashboard with live search and category/venue/date/price filters.
- Ticket booking modal with live total calculation; **Book** button automatically disables for sold-out or already-started events.
- **My Bookings** page displaying booking status, timestamps, total price, and **Cancel** action for eligible reservations.
- **Admin** dashboard to create, edit, delete events, and add seat capacity.

## Screenshots

### Authentication
| Login | Register |
|---|---|
| ![Login](screenshots/login.png) | ![Register](screenshots/register.png) |

### Events Dashboard
Browse upcoming events with search and filters (event code, name, venue, category, price range, date range). Admins also see inline **+10 Seats**, **Edit**, and **Delete** actions.

![Events Dashboard](screenshots/events-dashboard.png)

### Admin Event Management
Create events, edit or delete them, and add seat capacity.

![Admin Event Management](screenshots/admin-manage-events.png)

### Profile & Booking Activity
Booking summary, per-event inventory, tickets sold, and revenue.

![Profile Overview](screenshots/profile-overview.png)

![Event Stats and Bookings](screenshots/profile-event-stats-bookings.png)

## Project Structure

```text
event-ticket-booking/
├── backend/
│   ├── src/
│   │   ├── constants.js
│   │   ├── app.js
│   │   ├── index.js
│   │   ├── db/
│   │   │   ├── index.js
│   │   │   └── seed.js
│   │   ├── models/
│   │   │   ├── user.model.js
│   │   │   ├── event.model.js
│   │   │   └── booking.model.js
│   │   ├── middlewares/
│   │   │   └── auth.middleware.js
│   │   ├── controllers/
│   │   │   ├── auth.controller.js
│   │   │   ├── event.controller.js
│   │   │   ├── booking.controller.js
│   │   │   └── healthcheck.controller.js
│   │   ├── routes/
│   │   │   ├── auth.routes.js
│   │   │   ├── event.routes.js
│   │   │   ├── booking.routes.js
│   │   │   └── healthcheck.routes.js
│   │   └── utils/
│   │       ├── ApiErrors.js
│   │       ├── ApiResponse.js
│   │       └── asyncHandler.js
│   └── tests/
│       ├── testHelper.js
│       ├── auth.test.js
│       ├── events.test.js
│       └── bookings.test.js
├── frontend/
│   ├── index.html
│   ├── tailwind.config.js
│   ├── vite.config.js
│   └── src/
│       ├── api/client.js
│       ├── context/AuthContext.jsx
│       ├── components/
│       │   ├── Navbar.jsx
│       │   ├── EventCard.jsx
│       │   └── BookingModal.jsx
│       └── pages/
│           ├── AuthPage.jsx
│           ├── EventsDashboard.jsx
│           ├── MyBookingsPage.jsx
│           └── AdminDashboard.jsx
├── prompts/
├── TEST_REPORT.md
└── README.md
```

## Setup & Running Locally

### Prerequisites
- Node.js 20+
- A running MongoDB instance (local `mongod` or MongoDB Atlas URI)

### 1. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
# Update MONGODB_URL and token secrets in .env if needed
npm run seed   # Optional: creates demo user, demo admin, and sample upcoming events
npm run dev    # Starts Express server on http://localhost:8000
```

Seeded accounts created by `npm run seed`:
- **Admin:** `admin@eventhub.dev` / `Admin@123`
- **User:** `user@eventhub.dev` / `User@123`

### 2. Frontend Setup
```bash
cd frontend
npm install
npm run dev    # Starts Vite dev server on http://localhost:5173 (proxies /api to :8000)
```

### 3. Running Tests
```bash
cd backend
npm test
```
Tests run against an isolated `mongodb-memory-server` instance (or `TEST_MONGODB_URI` if set).

## My AI Usage

- **AI Tools Used:** Antigravity (powered by Gemini).
- **How AI Was Used:**
  - **Frontend:** Used AI to generate the React + Tailwind CSS SPA, including the auth views, events dashboard, booking modal, My Bookings page, and Admin dashboard.
  - **Test design:** Used AI to design the test suite (`auth.test.js`, `events.test.js`, `bookings.test.js`), including the test cases and edge cases covering atomic seat decrements, price snapshots, inclusive date-range filtering, and double-cancellation protection.
- **Reflection:** AI sped up the frontend work and helped me think through thorough test coverage and edge cases. The backend (models, controllers, routes, middlewares, and business logic) was written by me, with the AI-designed tests used to verify that it handled those edge cases correctly.