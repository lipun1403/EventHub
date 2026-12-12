import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { app } from "../src/app.js";
import { User } from "../src/models/user.model.js";
import { Event } from "../src/models/event.model.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testHelper.js";

async function createAccount(role = "user", suffix = "1") {
  const user = await User.create({
    fullName: `Pay ${role} ${suffix}`,
    username: `pay${role}${suffix}`,
    email: `pay${role}${suffix}@example.com`,
    password: "Password@123",
    role,
  });
  return { user, token: user.generateAccessToken() };
}

function futureDate(daysAhead = 7) {
  return new Date(Date.now() + daysAhead * 24 * 60 * 60 * 1000);
}

describe("Payments Gateway API (/api/payments)", () => {
  before(async () => {
    await connectTestDB();
  });

  beforeEach(async () => {
    await clearTestDB();
  });

  after(async () => {
    await disconnectTestDB();
  });

  it("creates order, verifies UPI/card payment with HMAC signature, and completes booking", async () => {
    const { user: admin } = await createAccount("admin", "1");
    const { token: userToken } = await createAccount("user", "1");

    const event = await Event.create({
      eventCode: "PAY-101",
      name: "Live Arena Concert",
      venue: "City Dome",
      category: "concert",
      dateTime: futureDate(5),
      ticketPrice: 80,
      seatsAvailable: 10,
      createdBy: admin._id,
    });

    const orderRes = await request(app)
      .post("/api/payments/create-order")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ eventId: event._id, tickets: 2 });

    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.body.data.amount, 160);
    assert.equal(orderRes.body.data.currency, "INR");
    assert.ok(orderRes.body.data.orderId);

    const verifyRes = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        orderId: orderRes.body.data.orderId,
        paymentMethod: "upi",
        paymentDetails: { upiId: "alex@upi" },
      });

    assert.equal(verifyRes.status, 200);
    assert.ok(verifyRes.body.data.transactionId);
    assert.ok(verifyRes.body.data.paymentSignature);

    const bookRes = await request(app)
      .post(`/api/events/${event._id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        tickets: 2,
        paymentOrderId: orderRes.body.data.orderId,
        paymentSignature: verifyRes.body.data.paymentSignature,
      });

    assert.equal(bookRes.status, 201);
    assert.equal(bookRes.body.data.payment.transactionId, verifyRes.body.data.transactionId);
    assert.equal(bookRes.body.data.payment.method, "upi");
    assert.equal(bookRes.body.data.payment.status, "paid");

    // Reusing the same paymentOrderId must fail
    const replayRes = await request(app)
      .post(`/api/events/${event._id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        tickets: 2,
        paymentOrderId: orderRes.body.data.orderId,
        paymentSignature: verifyRes.body.data.paymentSignature,
      });
    assert.equal(replayRes.status, 400);
  });

  it("rejects tampered signature, unpaid orders, and invalid payment details", async () => {
    const { user: admin } = await createAccount("admin", "1");
    const { token: userToken } = await createAccount("user", "1");

    const event = await Event.create({
      eventCode: "PAY-202",
      name: "Tech Summit",
      venue: "Convention Center",
      category: "conference",
      dateTime: futureDate(6),
      ticketPrice: 50,
      seatsAvailable: 10,
      createdBy: admin._id,
    });

    const orderRes = await request(app)
      .post("/api/payments/create-order")
      .set("Authorization", `Bearer ${userToken}`)
      .send({ eventId: event._id, tickets: 1 });

    // Unpaid order cannot book
    const unpaidBook = await request(app)
      .post(`/api/events/${event._id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        tickets: 1,
        paymentOrderId: orderRes.body.data.orderId,
        paymentSignature: "fake-sig",
      });
    assert.equal(unpaidBook.status, 400);

    // Invalid card details fail verification
    const badCard = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        orderId: orderRes.body.data.orderId,
        paymentMethod: "card",
        paymentDetails: { cardNumber: "123", expiry: "99", cvv: "1" },
      });
    assert.equal(badCard.status, 400);

    // Valid card verification, then tampered signature on book fails
    const goodCard = await request(app)
      .post("/api/payments/verify")
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        orderId: orderRes.body.data.orderId,
        paymentMethod: "card",
        paymentDetails: {
          cardNumber: "4242 4242 4242 4242",
          expiry: "12/28",
          cvv: "123",
        },
      });
    assert.equal(goodCard.status, 200);

    const tamperedBook = await request(app)
      .post(`/api/events/${event._id}/book`)
      .set("Authorization", `Bearer ${userToken}`)
      .send({
        tickets: 1,
        paymentOrderId: orderRes.body.data.orderId,
        paymentSignature: "tampered-signature",
      });
    assert.equal(tamperedBook.status, 400);
  });
});
