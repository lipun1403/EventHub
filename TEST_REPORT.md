# Test Report

## Backend Integration & Unit Test Suite

Command executed in `backend/`:
```bash
npm test
```
Runner: `node --experimental-vm-modules --test tests/*.test.js`

### Results Summary
- **Total Suites:** 4 (`Auth API`, `Events API`, `Bookings API`, `Payments Gateway API`)
- **Total Tests:** 25
- **Passed:** 25
- **Failed:** 0
- **Skipped:** 0

### Covered Cases
1. **Auth API (`tests/auth.test.js`) — 9/9 passed**
   - Email verification code issuance (`POST /api/auth/send-verification-code`) and registration when code matches
   - Missing or incorrect verification code rejection (`400`) without creating user
   - Expired verification code rejection (`400`)
   - Admin registration and invalid role rejection (`400`)
   - Missing-field rejection (`400`)
   - Duplicate email/username conflict (`409`)
   - Login token issuance (`200`)
   - Invalid credential rejection (`401`)
   - Authenticated profile lookup on `GET /api/auth/me` (`200`)
2. **Events API (`tests/events.test.js`) — 7/7 passed**
   - Unauthenticated access rejection (`401`)
   - Admin-only event creation and non-admin blocking (`403`)
   - Duplicate `eventCode` rejection on both create and update (`409`)
   - Upcoming-only listing on `GET /api/events`
   - Search by `name`, `venue`, `category`, `minPrice`/`maxPrice`, and inclusive `startDate`/`endDate`
   - Admin seat addition (`POST /api/events/:id/add-seats`) and event deletion (`DELETE /api/events/:id`)
   - Admin managed events metadata aggregation (`GET /api/events/managed`) and non-admin blocking (`403`)
3. **Bookings API (`tests/bookings.test.js`) — 7/7 passed**
   - Ticket booking, `totalPrice` calculation, and `seatsAvailable` decrement
   - Price snapshot preservation after admin price update
   - Invalid ticket counts (`0`, negative, fractional, non-numeric, exceeding seats) rejection (`400`) without mutating seats
   - Past-event booking rejection (`400`)
   - User-scoped booking listing (`GET /api/bookings/me`)
   - Owner cancellation, seat restoration, double-cancellation prevention (`400`), and unauthorized cancellation rejection (`403`)
   - Cancellation rejection after event start (`400`)
4. **Payments Gateway API (`tests/payments.test.js`) — 2/2 passed**
   - Order creation, UPI/Card HMAC-SHA256 verification, booking linkage, and replay prevention (`400`)
   - Tampered signature, unpaid order, and invalid payment detail rejection (`400`)

## Frontend Production Build

Command executed in `frontend/`:
```bash
npm run build
```
- **Status:** Passed (`vite build` bundled `dist/index.html`, CSS, and JS assets with 0 errors).
