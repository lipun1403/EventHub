import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { app } from "../src/app.js";
import { User } from "../src/models/user.model.js";
import { Event } from "../src/models/event.model.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testHelper.js";

async function createAccount(role = "user", suffix = "1") {
  const user = await User.create({
    fullName: `Booking ${role} ${suffix}`,
    username: `b${role}${suffix}`,
    email: `b${role}${suffix}@example.com`,
    password: "Password@123",
    role,
  });
  return { user, token: user.generateAccessToken() };
}

function futureDate(daysAhead = 7) {
  return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
}

function pastDate(daysAgo = 2) {
  return new Date(Date.now() - daysAgo * 24 * 60 * 60 * 1000);
}

describe("Bookings API (/api/events/:id/book & /api/bookings/*)", () => {
  before(async () => {
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  after(async () => {
    await disconnectTestDB();
  });

  it("books tickets, stores totalPrice snapshot, and decrements seatsAvailable", async () => {
    const { user: admin } = await createAccount("admin", "1");
    const { token: userToken } = await createAccount("user", "1");

    const event = await Event.create({
      eventCode: "BOOK-01",
      name: "Symphony Gala",
      venue: "Opera House",
      category: "concert",
      dateTime: futureDate(10),
      ticketPrice: 75,
      seatsAvailable: 10,
      createdBy: admin._id,
    });

    const res = await request(app)
      .post(`/api/events/${event._id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 3 });

    assert.equal(res.status, 201);
    assert.equal(res.body.data.tickets, 3);
    assert.equal(res.body.data.totalPrice, 225);
    assert.equal(res.body.data.status, "confirmed");
    assert.ok(res.body.data.bookedAt);

    const updatedEvent = await Event.findById(event._id);
    assert.equal(updatedEvent.seatsAvailable, 7);
  });

  it("preserves booking totalPrice snapshot even if event ticketPrice changes later", async () => {
    const { user: admin, token: adminToken } = await createAccount("admin", "1");
    const { token: userToken } = await createAccount("user", "1");

    const event = await Event.create({
      eventCode: "SNAP-01",
      name: "Price Lock Event",
      venue: "Hall A",
      category: "conference",
      dateTime: futureDate(10),
      ticketPrice: 100,
      seatsAvailable: 10,
      createdBy: admin._id,
    });

    const bookRes = await request(app)
      .post(`/api/events/${event._id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 2 });
    assert.equal(bookRes.status, 201);
    assert.equal(bookRes.body.data.totalPrice, 200);

    await request(app)
      .put(`/api/events/${event._id}`)
      .set("Authorization", `Bearer ${adminToken}`)
      .send({ ticketPrice: 150 });

    const myBookings = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", `Bearer ${userToken}`);
    assert.equal(myBookings.body.data[0].totalPrice, 200);
  });

  it("rejects invalid ticket counts and overselling without changing seatsAvailable", async () => {
    const { user: admin } = await createAccount("admin", "1");
    const { token: userToken } = await createAccount("user", "1");

    const event = await Event.create({
      eventCode: "BOOK-02",
      name: "Limited Show",
      venue: "Studio 1",
      category: "theatre",
      dateTime: futureDate(5),
      ticketPrice: 50,
      seatsAvailable: 4,
      createdBy: admin._id,
    });

    for (const invalidTickets of [0, -2, 1.5, "two", 5]) {
      const res = await request(app)
        .post(`/api/events/${event._id}/book`)
        .set("Authorization", `Bearer ${userToken}`)
        .send({ tickets: invalidTickets });

      assert.equal(res.status, 400);
    }

    const unchangedEvent = await Event.findById(event._id);
    assert.equal(unchangedEvent.seatsAvailable, 4);
  });

  it("rejects booking past events", async () => {
    const { user: admin } = await createAccount("admin", "1");
    const { token: userToken } = await createAccount("user", "1");

    const pastEvent = await Event.create({
      eventCode: "PAST-BOOK",
      name: "Yesterday Concert",
      venue: "City Hall",
      category: "concert",
      dateTime: pastDate(1),
      ticketPrice: 40,
      seatsAvailable: 15,
      createdBy: admin._id,
    });

    const res = await request(app)
      .post(`/api/events/${pastEvent._id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({ tickets: 1 });

    assert.equal(res.status, 400);
    const unchanged = await Event.findById(pastEvent._id);
    assert.equal(unchanged.seatsAvailable, 15);
  });

  it("lists only logged-in user's bookings on GET /api/bookings/me", async () => {
    const { user: admin } = await createAccount("admin", "1");
    const { token: tokenA } = await createAccount("user", "A");
    const { token: tokenB } = await createAccount("user", "B");

    const event = await Event.create({
      eventCode: "ME-01",
      name: "DevFest",
      venue: "Tech Park",
      category: "conference",
      dateTime: futureDate(8),
      ticketPrice: 100,
      seatsAvailable: 30,
      createdBy: admin._id,
    });

    await request(app)
      .post(`/api/events/${event._id}/book`)
      .set("Authorization", `Bearer ${tokenA}`)
      .send({ tickets: 2 });

    await request(app)
      .post(`/api/events/${event._id}/book`)
      .set("Authorization", `Bearer ${tokenB}`)
      .send({ tickets: 1 });

    const myBookingsRes = await request(app)
      .get("/api/bookings/me")
      .set("Authorization", `Bearer ${tokenA}`);

    assert.equal(myBookingsRes.status, 200);
    assert.equal(myBookingsRes.body.data.length, 1);
    assert.equal(myBookingsRes.body.data[0].tickets, 2);
    assert.equal(myBookingsRes.body.data[0].event.eventCode, "ME-01");
  });

  it("cancels booking, restores seats, prevents double-cancel and unauthorized cancel", async () => {
    const { user: admin } = await createAccount("admin", "1");
    const { token: ownerToken } = await createAccount("user", "owner");
    const { token: otherToken } = await createAccount("user", "other");

    const event = await Event.create({
      eventCode: "CAN-01",
      name: "Championship Match",
      venue: "National Arena",
      category: "sports",
      dateTime: futureDate(6),
      ticketPrice: 60,
      seatsAvailable: 10,
      createdBy: admin._id,
    });

    const bookRes = await request(app)
      .post(`/api/events/${event._id}/book`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ tickets: 4 });

    const bookingId = bookRes.body.data._id;

    // Unauthorized user cannot cancel
    const otherCancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${otherToken}`);
    assert.equal(otherCancelRes.status, 403);

    // Owner cancels once
    const cancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${ownerToken}`);
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.body.data.status, "cancelled");

    let refreshedEvent = await Event.findById(event._id);
    assert.equal(refreshedEvent.seatsAvailable, 10);

    // Cannot cancel twice
    const secondCancelRes = await request(app)
      .post(`/api/bookings/${bookingId}/cancel`)
      .set("Authorization", `Bearer ${ownerToken}`);
    assert.equal(secondCancelRes.status, 400);

    refreshedEvent = await Event.findById(event._id);
    assert.equal(refreshedEvent.seatsAvailable, 10);
  });

  it("rejects cancellation after the event has already started", async () => {
    const { user: admin } = await createAccount("admin", "1");
    const { token: ownerToken } = await createAccount("user", "owner");

    const event = await Event.create({
      eventCode: "CAN-PAST",
      name: "Starting Soon Show",
      venue: "Main Stage",
      category: "concert",
      dateTime: futureDate(2),
      ticketPrice: 50,
      seatsAvailable: 10,
      createdBy: admin._id,
    });

    const bookRes = await request(app)
      .post(`/api/events/${event._id}/book`)
      .set("Authorization", `Bearer ${ownerToken}`)
      .send({ tickets: 2 });

    // Simulate event having started
    await Event.findByIdAndUpdate(event._id, { dateTime: pastDate(1) });

    const cancelRes = await request(app)
      .post(`/api/bookings/${bookRes.body.data._id}/cancel`)
      .set("Authorization", `Bearer ${ownerToken}`);
    assert.equal(cancelRes.status, 400);
  });
});
