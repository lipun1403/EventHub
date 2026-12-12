import crypto from "node:crypto";
import { isValidObjectId } from "mongoose";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiErrors.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { Event } from "../models/event.model.js";
import { PaymentOrder } from "../models/paymentOrder.model.js";

const ORDER_TTL_MS = 15 * 60 * 1000;

function getPaymentSecret() {
  return (
    process.env.PAYMENT_GATEWAY_SECRET ||
    process.env.ACCESS_TOKEN_SECRET ||
    "eventhub-free-gateway-secret"
  );
}

export function generatePaymentSignature(orderId, transactionId) {
  return crypto
    .createHmac("sha256", getPaymentSecret())
    .update(`${orderId}|${transactionId}`)
    .digest("hex");
}

export function isValidPaymentSignature(orderId, transactionId, signature) {
  if (typeof signature !== "string" || !signature) return false;
  const expected = generatePaymentSignature(orderId, transactionId);
  const providedBuf = Buffer.from(signature, "utf8");
  const expectedBuf = Buffer.from(expected, "utf8");
  if (providedBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

function validatePaymentDetails(method, details = {}) {
  if (!["card", "upi", "netbanking"].includes(method)) {
    throw new ApiError(
      400,
      'Payment method must be "card", "upi", or "netbanking"'
    );
  }

  if (method === "card") {
    const digits = String(details.cardNumber || "").replace(/\s+/g, "");
    const cvv = String(details.cvv || "").trim();
    const expiry = String(details.expiry || "").trim();
    if (!/^\d{12,19}$/.test(digits)) {
      throw new ApiError(400, "Valid test card number (12-19 digits) is required");
    }
    if (!/^\d{2}\/\d{2}$/.test(expiry)) {
      throw new ApiError(400, "Valid card expiry (MM/YY) is required");
    }
    if (!/^\d{3,4}$/.test(cvv)) {
      throw new ApiError(400, "Valid 3 or 4 digit CVV is required");
    }
  } else if (method === "upi") {
    const upiId = String(details.upiId || "").trim();
    if (!/^[\w.\-]+@[\w.\-]+$/.test(upiId)) {
      throw new ApiError(400, "Valid UPI ID (e.g. name@upi) is required");
    }
  } else if (method === "netbanking") {
    const bank = String(details.bank || "").trim();
    if (!bank) {
      throw new ApiError(400, "Bank selection is required for NetBanking");
    }
  }
}

const createPaymentOrder = asyncHandler(async (req, res) => {
  const { eventId, tickets } = req.body;

  if (!isValidObjectId(eventId)) {
    throw new ApiError(400, "Invalid event ID");
  }

  if (
    typeof tickets !== "number" ||
    !Number.isInteger(tickets) ||
    tickets < 1
  ) {
    throw new ApiError(
      400,
      "Ticket count must be a whole number of at least 1"
    );
  }

  const event = await Event.findById(eventId);
  if (!event) {
    throw new ApiError(404, "Event not found");
  }

  if (event.dateTime <= new Date()) {
    throw new ApiError(400, "Cannot pay for a past event");
  }

  if (event.seatsAvailable < tickets) {
    throw new ApiError(
      400,
      `Only ${event.seatsAvailable} seat(s) available`
    );
  }

  const amount = Number((event.ticketPrice * tickets).toFixed(2));
  const orderId = `ORD-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;

  const order = await PaymentOrder.create({
    orderId,
    user: req.user._id,
    event: event._id,
    tickets,
    amount,
    currency: "INR",
    status: "created",
    expiresAt: new Date(Date.now() + ORDER_TTL_MS),
  });

  return res.status(201).json(
    new ApiResponse(
      201,
      {
        orderId: order.orderId,
        amount: order.amount,
        currency: order.currency,
        tickets: order.tickets,
        eventId: event._id,
        eventName: event.name,
      },
      "Payment order created"
    )
  );
});

const verifyPayment = asyncHandler(async (req, res) => {
  const { orderId, paymentMethod, paymentDetails } = req.body;

  if (!orderId || typeof orderId !== "string") {
    throw new ApiError(400, "orderId is required");
  }

  validatePaymentDetails(paymentMethod, paymentDetails);

  const order = await PaymentOrder.findOne({ orderId: orderId.trim() });
  if (!order) {
    throw new ApiError(404, "Payment order not found");
  }

  if (order.user.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "Not authorized to pay for this order");
  }

  if (order.expiresAt <= new Date()) {
    throw new ApiError(400, "Payment order has expired");
  }

  if (order.status !== "created") {
    throw new ApiError(400, `Payment order is already ${order.status}`);
  }

  const transactionId = `TXN-${crypto.randomBytes(6).toString("hex").toUpperCase()}`;
  const signature = generatePaymentSignature(order.orderId, transactionId);
  const paidAt = new Date();

  const paidOrder = await PaymentOrder.findOneAndUpdate(
    { _id: order._id, status: "created" },
    {
      $set: {
        paymentMethod,
        transactionId,
        signature,
        status: "paid",
        paidAt,
      },
    },
    { new: true }
  );

  if (!paidOrder) {
    throw new ApiError(400, "Payment order could not be verified");
  }

  return res.status(200).json(
    new ApiResponse(
      200,
      {
        orderId: paidOrder.orderId,
        transactionId: paidOrder.transactionId,
        paymentSignature: paidOrder.signature,
        paymentMethod: paidOrder.paymentMethod,
        amount: paidOrder.amount,
        paidAt: paidOrder.paidAt,
      },
      "Payment verified successfully"
    )
  );
});

export { createPaymentOrder, verifyPayment };
