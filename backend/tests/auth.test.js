import { describe, it, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import request from "supertest";
import { app } from "../src/app.js";
import { User } from "../src/models/user.model.js";
import { EmailVerification } from "../src/models/emailVerification.model.js";
import { setEmailSender } from "../src/utils/mailer.js";
import { connectTestDB, clearTestDB, disconnectTestDB } from "./testHelper.js";

describe("Auth API (/api/auth)", () => {
  const sentEmails = new Map();

  before(async () => {
    await connectTestDB();
    setEmailSender(async (email, code) => {
      sentEmails.set(email.toLowerCase(), code);
      return { deliveredVia: "test-spy" };
    });
  });

  beforeEach(async () => {
    sentEmails.clear();
    await clearTestDB();
  });

  after(async () => {
    setEmailSender(null);
    await disconnectTestDB();
  });

  async function requestCodeAndRegister({
    fullName,
    username,
    email,
    password,
    role,
  }) {
    const codeRes = await request(app)
      .post("/api/auth/send-verification-code")
      .send({ email, username });
    assert.equal(codeRes.status, 200);

    const verificationCode = sentEmails.get(email.toLowerCase());
    assert.ok(verificationCode, "Verification code should be sent via email");

    return request(app).post("/api/auth/register").send({
      fullName,
      username,
      email,
      password,
      ...(role ? { role } : {}),
      verificationCode,
    });
  }

  it("sends verification code and registers a new user when code matches", async () => {
    const res = await requestCodeAndRegister({
      fullName: "Alice Johnson",
      username: "alicej",
      email: "alice@example.com",
      password: "Password@123",
    });

    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.user.email, "alice@example.com");
    assert.equal(res.body.data.user.role, "user");
    assert.equal(res.body.data.user.password, undefined);
    assert.equal(res.body.data.user.refreshToken, undefined);
    assert.ok(res.body.data.accessToken);
  });

  it("rejects registration when verification code is missing or wrong without creating user", async () => {
    await request(app)
      .post("/api/auth/send-verification-code")
      .send({ email: "verifyfail@example.com", username: "verifyfail" });

    const missingRes = await request(app).post("/api/auth/register").send({
      fullName: "Fail User",
      username: "verifyfail",
      email: "verifyfail@example.com",
      password: "Password@123",
    });
    assert.equal(missingRes.status, 400);

    const wrongRes = await request(app).post("/api/auth/register").send({
      fullName: "Fail User",
      username: "verifyfail",
      email: "verifyfail@example.com",
      password: "Password@123",
      verificationCode: "000000",
    });
    assert.equal(wrongRes.status, 400);

    const createdUser = await User.findOne({ email: "verifyfail@example.com" });
    assert.equal(createdUser, null);
  });

  it("rejects expired verification codes", async () => {
    await request(app)
      .post("/api/auth/send-verification-code")
      .send({ email: "expired@example.com", username: "expireduser" });

    const code = sentEmails.get("expired@example.com");
    await EmailVerification.findOneAndUpdate(
      { email: "expired@example.com" },
      { expiresAt: new Date(Date.now() - 1000) }
    );

    const res = await request(app).post("/api/auth/register").send({
      fullName: "Expired User",
      username: "expireduser",
      email: "expired@example.com",
      password: "Password@123",
      verificationCode: code,
    });

    assert.equal(res.status, 400);
    assert.equal(await User.findOne({ email: "expired@example.com" }), null);
  });

  it("allows registering an admin user and rejects invalid roles", async () => {
    const adminRes = await requestCodeAndRegister({
      fullName: "Admin User",
      username: "adminuser",
      email: "adminreg@example.com",
      password: "Password@123",
      role: "admin",
    });

    assert.equal(adminRes.status, 201);
    assert.equal(adminRes.body.data.user.role, "admin");

    await request(app)
      .post("/api/auth/send-verification-code")
      .send({ email: "badrole@example.com", username: "badrole" });

    const invalidRes = await request(app).post("/api/auth/register").send({
      fullName: "Bad Role",
      username: "badrole",
      email: "badrole@example.com",
      password: "Password@123",
      role: "superadmin",
      verificationCode: sentEmails.get("badrole@example.com"),
    });

    assert.equal(invalidRes.status, 400);
  });

  it("rejects registration with missing fields", async () => {
    const res = await request(app).post("/api/auth/register").send({
      fullName: "Alice",
      email: "",
      password: "Password@123",
      verificationCode: "123456",
    });

    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });

  it("rejects duplicate email or username with 409", async () => {
    await requestCodeAndRegister({
      fullName: "Alice Johnson",
      username: "alicej",
      email: "alice@example.com",
      password: "Password@123",
    });

    const dupCodeRes = await request(app)
      .post("/api/auth/send-verification-code")
      .send({ email: "alice2@example.com", username: "alicej" });

    assert.equal(dupCodeRes.status, 409);
    assert.equal(dupCodeRes.body.success, false);
  });

  it("logs in an existing user and returns accessToken", async () => {
    await requestCodeAndRegister({
      fullName: "Bob Smith",
      username: "bobsmith",
      email: "bob@example.com",
      password: "Secret@123",
    });

    const res = await request(app).post("/api/auth/login").send({
      email: "bob@example.com",
      password: "Secret@123",
    });

    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.data.accessToken);
    assert.equal(res.body.data.user.email, "bob@example.com");
  });

  it("rejects invalid credentials with 401", async () => {
    await requestCodeAndRegister({
      fullName: "Bob Smith",
      username: "bobsmith",
      email: "bob@example.com",
      password: "Secret@123",
    });

    const res = await request(app).post("/api/auth/login").send({
      email: "bob@example.com",
      password: "WrongPassword",
    });

    assert.equal(res.status, 401);
  });

  it("returns current user on GET /api/auth/me when authenticated", async () => {
    const reg = await requestCodeAndRegister({
      fullName: "Carol Danvers",
      username: "carol",
      email: "carol@example.com",
      password: "Password@123",
    });

    const token = reg.body.data.accessToken;
    const meRes = await request(app)
      .get("/api/auth/me")
      .set("Authorization", `Bearer ${token}`);

    assert.equal(meRes.status, 200);
    assert.equal(meRes.body.data.email, "carol@example.com");
  });
});
