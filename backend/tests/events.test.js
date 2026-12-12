import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { app } from "../src/app.js";
import { User } from "../src/models/user.model.js";
import { Event } from "../src/models/event.model.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testHelper.js";

async function createAccount(role = "user", suffix = "1") {
  const user = await User.create({
    fullName: `Test ${role} ${suffix}`,
    username: `${role}${suffix}`,
    email: `${role}${suffix}@example.com`,
    password: "Password@123",
    role,
  });
  const token = user.generateAccessToken();
  return { user, token };
}

function futureDate(daysAhead = 10) {
  return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000).toISOString();
}

function pastDate(daysAgo = 2) {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000).toISOString();
}

describe("Events API (/api/events)", () => {
  before(async () => {
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  after(async () => {
    await disconnectTestDB();
  });

  it("rejects unauthenticated access to protected event endpoints", async () => {
    const res = await request(app).get("/api/events");
    assert.equal(res.status, 401);
  });

  it("allows admin to create an event with auto-generated code and blocks non-admin users", async () => {
    const { token: userToken } = await createAccount("user", "1");
    const { token: adminToken } = await createAccount("admin", "1");

    const payload = {
      name: "JS Global Summit",
      venue: "Bengaluru Convention Center",
      category: "conference",
      dateTime: futureDate(15),
      ticketPrice: 120,
      seatsAvailable: 200,
    };

    const userRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${userToken}`)
      .send(payload);
    assert.equal(userRes.status, 403);

    const adminRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send(payload);

    assert.equal(adminRes.status, 201);
    assert.match(adminRes.body.data.eventCode, /^CONF-[A-F0-9]{6}$/);
    assert.equal(adminRes.body.data.seatsAvailable, 200);
  });

  it("generates unique event codes automatically and rejects duplicate codes on update", async () => {
    const { token: adminToken } = await createAccount("admin", "1");

    const first = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Rock Night",
        venue: "Arena A",
        category: "concert",
        dateTime: futureDate(5),
        ticketPrice: 50,
        seatsAvailable: 100,
      });
    assert.equal(first.status, 201);
    assert.match(first.body.data.eventCode, /^CONC-[A-F0-9]{6}$/);

    const second = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Tech Talk",
        venue: "Hall B",
        category: "conference",
        dateTime: futureDate(9),
        ticketPrice: 75,
        seatsAvailable: 60,
      });
    assert.equal(second.status, 201);
    assert.notEqual(second.body.data.eventCode, first.body.data.eventCode);

    const conflictUpdate = await request(app)
      .put(`/api/events/${second.body.data._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ eventCode: first.body.data.eventCode });
    assert.equal(conflictUpdate.status, 409);

    const sameCodeUpdate = await request(app)
      .put(`/api/events/${second.body.data._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ eventCode: second.body.data.eventCode, name: "Tech Talk Updated" });
    assert.equal(sameCodeUpdate.status, 200);
    assert.equal(sameCodeUpdate.body.data.name, "Tech Talk Updated");
  });

  it("lists only upcoming events on GET /api/events", async () => {
    const { user, token } = await createAccount("user", "1");

    await Event.create([
      {
        eventCode: "PAST-01",
        name: "Past Show",
        venue: "Old Hall",
        category: "theatre",
        dateTime: pastDate(3),
        ticketPrice: 30,
        seatsAvailable: 20,
        createdBy: user._id,
      },
      {
        eventCode: "UP-01",
        name: "Upcoming Jazz",
        venue: "Blue Note",
        category: "concert",
        dateTime: futureDate(4),
        ticketPrice: 45,
        seatsAvailable: 50,
        createdBy: user._id,
      },
    ]);

    const res = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${token}`);

    assert.equal(res.status, 200);
    assert.equal(res.body.data.length, 1);
    assert.equal(res.body.data[0].eventCode, "UP-01");
  });

  it("searches events by name, venue, category, date range, and price range", async () => {
    const { user, token } = await createAccount("user", "1");

    await Event.create([
      {
        eventCode: "S-1",
        name: "Indie Music Fest",
        venue: "Mumbai Dome",
        category: "concert",
        dateTime: futureDate(5),
        ticketPrice: 40,
        seatsAvailable: 100,
        createdBy: user._id,
      },
      {
        eventCode: "S-2",
        name: "AI Developers Conference",
        venue: "Delhi Tech Hub",
        category: "conference",
        dateTime: futureDate(20),
        ticketPrice: 150,
        seatsAvailable: 300,
        createdBy: user._id,
      },
      {
        eventCode: "S-3",
        name: "Championship Finals",
        venue: "Mumbai Stadium",
        category: "sports",
        dateTime: futureDate(12),
        ticketPrice: 90,
        seatsAvailable: 500,
        createdBy: user._id,
      },
    ]);

    const byName = await request(app)
      .get("/api/events/search?name=indie")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(byName.status, 200);
    assert.equal(byName.body.data.length, 1);
    assert.equal(byName.body.data[0].eventCode, "S-1");

    const byCode = await request(app)
      .get("/api/events/search?eventCode=s-2")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(byCode.status, 200);
    assert.equal(byCode.body.data.length, 1);
    assert.equal(byCode.body.data[0].eventCode, "S-2");

    const byVenueAndPrice = await request(app)
      .get("/api/events/search?venue=Mumbai&minPrice=50&maxPrice=120")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(byVenueAndPrice.status, 200);
    assert.equal(byVenueAndPrice.body.data.length, 1);
    assert.equal(byVenueAndPrice.body.data[0].eventCode, "S-3");

    const byCategory = await request(app)
      .get("/api/events/search?category=conference")
      .set("Authorization", `Bearer ${token}`);
    assert.equal(byCategory.status, 200);
    assert.equal(byCategory.body.data.length, 1);
    assert.equal(byCategory.body.data[0].eventCode, "S-2");

    const byDateRange = await request(app)
      .get(`/api/events/search?startDate=${futureDate(10)}&endDate=${futureDate(15)}`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(byDateRange.status, 200);
    assert.equal(byDateRange.body.data.length, 1);
    assert.equal(byDateRange.body.data[0].eventCode, "S-3");

    const event3Day = new Date(futureDate(12)).toISOString().slice(0, 10);
    const inclusiveEnd = await request(app)
      .get(`/api/events/search?startDate=${event3Day}&endDate=${event3Day}`)
      .set("Authorization", `Bearer ${token}`);
    assert.equal(inclusiveEnd.status, 200);
    assert.equal(inclusiveEnd.body.data.length, 1);
    assert.equal(inclusiveEnd.body.data[0].eventCode, "S-3");
  });

  it("allows admin to add seats and delete an event", async () => {
    const { token: adminToken } = await createAccount("admin", "1");

    const created = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Hamlet",
        venue: "Grand Theatre",
        category: "theatre",
        dateTime: futureDate(6),
        ticketPrice: 80,
        seatsAvailable: 20,
      });

    const eventId = created.body.data._id;

    const addInvalid = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ seats: -10 });
    assert.equal(addInvalid.status, 400);

    const addSeats = await request(app)
      .post(`/api/events/${eventId}/add-seats`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ seats: 50 });
    assert.equal(addSeats.status, 200);
    assert.equal(addSeats.body.data.seatsAvailable, 70);

    const deleted = await request(app)
      .delete(`/api/events/${eventId}`)
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(deleted.status, 200);

    const listAfter = await request(app)
      .get("/api/events")
      .set("Authorization", `Bearer ${adminToken}`);
    assert.equal(listAfter.body.data.length, 0);
  });

  it("returns managed events with booking metadata for admin and blocks non-admins", async () => {
    const { token: userToken } = await createAccount("user", "1");
    const { token: adminToken } = await createAccount("admin", "1");

    const forbiddenRes = await request(app)
      .get("/api/events/managed")
      .set("Authorization", `Bearer ${userToken}`);
    assert.equal(forbiddenRes.status, 403);

    const evRes = await request(app)
      .post("/api/events")
      .set("Authorization", `Bearer ${adminToken}`)
      .send({
        name: "Metadata Summit",
        venue: "Expo Center",
        category: "conference",
        dateTime: futureDate(10),
        ticketPrice: 50,
        seatsAvailable: 20,
        description: "Full metadata check",
      });
    const eventId = evRes.body.data._id;
    const generatedCode = evRes.body.data.eventCode;

    // Book 3 tickets and 2 tickets, then cancel the 2-ticket booking
    await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 3 });

    const b2 = await request(app)
      .post(`/api/events/${eventId}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 2 });

    await request(app)
      .post(`/api/bookings/${b2.body.data._id}/cancel`)
      .set("Authorization", `Bearer ${userToken}`);

    const managedRes = await request(app)
      .get("/api/events/managed")
      .set("Authorization", `Bearer ${adminToken}`);

    assert.equal(managedRes.status, 200);
    assert.equal(managedRes.body.data.events.length, 1);
    const managed = managedRes.body.data.events[0];
    assert.equal(managed.eventCode, generatedCode);
    assert.equal(managed.ticketsSold, 3);
    assert.equal(managed.confirmedBookings, 1);
    assert.equal(managed.cancelledBookings, 1);
    assert.equal(managed.totalRevenue, 150);
    assert.equal(managed.seatsAvailable, 17);
    assert.equal(managed.totalCapacity, 20);
    assert.equal(managed.isCreatedByMe, true);
    assert.equal(managedRes.body.data.summary.totalRevenue, 150);
    assert.equal(managedRes.body.data.summary.totalTicketsSold, 3);
  });
});
