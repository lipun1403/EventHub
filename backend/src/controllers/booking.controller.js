import { isValidObjectId } from "mongoose";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiErrors.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { Event } from "../models/event.model.js";
import { Booking } from "../models/booking.model.js";
import { PaymentOrder } from "../models/paymentOrder.model.js";
import { isValidPaymentSignature } from "./payment.controller.js";

const bookTickets = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, "Invalid event ID");
  }

  const { tickets, paymentOrderId, paymentSignature } = req.body;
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

  const existingEvent = await Event.findById(id);
  if (!existingEvent) {
    throw new ApiError(404, "Event not found");
  }

  const now = new Date();
  if (existingEvent.dateTime <= now) {
    throw new ApiError(400, "Cannot book tickets for a past event");
  }

  if (existingEvent.seatsAvailable < tickets) {
    throw new ApiError(
      400,
      `Only ${existingEvent.seatsAvailable} seat(s) available`
    );
  }

  let verifiedPayment = null;
  if (paymentOrderId !== undefined) {
    const order = await PaymentOrder.findOne({ orderId: String(paymentOrderId).trim() });
    if (!order) {
      throw new ApiError(404, "Payment order not found");
    }
    if (order.user.toString() !== req.user._id.toString()) {
      throw new ApiError(403, "Payment order does not belong to current user");
    }
    if (order.event.toString() !== id || order.tickets !== tickets) {
      throw new ApiError(400, "Payment order does not match event or ticket count");
    }
    if (order.status !== "paid") {
      throw new ApiError(400, `Payment order is not valid for booking (${order.status})`);
    }
    if (!isValidPaymentSignature(order.orderId, order.transactionId, paymentSignature)) {
      throw new ApiError(400, "Invalid payment signature");
    }

    const consumedOrder = await PaymentOrder.findOneAndUpdate(
      { _id: order._id, status: "paid" },
      { $set: { status: "consumed" } },
      { new: true }
    );

    if (!consumedOrder) {
      throw new ApiError(400, "Payment order has already been used");
    }

    verifiedPayment = {
      orderId: consumedOrder.orderId,
      transactionId: consumedOrder.transactionId,
      method: consumedOrder.paymentMethod,
      status: "paid",
      paidAt: consumedOrder.paidAt,
    };
  }

  // Atomic conditional decrement prevents race-condition overselling
  const updatedEvent = await Event.findOneAndUpdate(
    {
      _id: id,
      dateTime: { $gt: now },
      seatsAvailable: { $gte: tickets },
    },
    { $inc: { seatsAvailable: -tickets } },
    { new: true }
  );

  if (!updatedEvent) {
    if (verifiedPayment) {
      await PaymentOrder.updateOne(
        { orderId: verifiedPayment.orderId, status: "consumed" },
        { $set: { status: "paid" } }
      );
    }
    throw new ApiError(
      400,
      "Unable to complete booking: event may have started or insufficient seats remain"
    );
  }

  const totalPrice = Number((updatedEvent.ticketPrice * tickets).toFixed(2));

  try {
    const booking = await Booking.create({
      user: req.user._id,
      event: updatedEvent._id,
      tickets,
      totalPrice,
      bookedAt: new Date(),
      status: "confirmed",
      ...(verifiedPayment ? { payment: verifiedPayment } : {}),
    });

    const populatedBooking = await Booking.findById(booking._id).populate(
      "event"
    );

    return res
      .status(201)
      .json(
        new ApiResponse(201, populatedBooking, "Tickets booked successfully")
      );
  } catch (err) {
    await Event.findByIdAndUpdate(id, { $inc: { seatsAvailable: tickets } });
    if (verifiedPayment) {
      await PaymentOrder.updateOne(
        { orderId: verifiedPayment.orderId, status: "consumed" },
        { $set: { status: "paid" } }
      );
    }
    throw err;
  }
});

const getMyBookings = asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ user: req.user._id })
    .populate("event")
    .sort({ bookedAt: -1 });

  return res
    .status(200)
    .json(
      new ApiResponse(200, bookings, "User bookings fetched successfully")
    );
});

const cancelBooking = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, "Invalid booking ID");
  }

  const booking = await Booking.findById(id);
  if (!booking) {
    throw new ApiError(404, "Booking not found");
  }

  if (booking.user.toString() !== req.user._id.toString()) {
    throw new ApiError(403, "Only the booking owner can cancel this booking");
  }

  if (booking.status === "cancelled") {
    throw new ApiError(400, "Booking is already cancelled");
  }

  const event = await Event.findById(booking.event);
  if (event && event.dateTime <= new Date()) {
    throw new ApiError(
      400,
      "Cannot cancel a booking after the event has started"
    );
  }

  // Atomic status transition ensures a booking cannot be cancelled twice concurrently
  const cancelledBooking = await Booking.findOneAndUpdate(
    {
      _id: id,
      user: req.user._id,
      status: "confirmed",
    },
    { $set: { status: "cancelled" } },
    { new: true }
  ).populate("event");

  if (!cancelledBooking) {
    throw new ApiError(400, "Booking is already cancelled");
  }

  if (event) {
    await Event.findByIdAndUpdate(event._id, {
      $inc: { seatsAvailable: booking.tickets },
    });
  }

  return res
    .status(200)
    .json(
      new ApiResponse(200, cancelledBooking, "Booking cancelled successfully")
    );
});

export { bookTickets, getMyBookings, cancelBooking };
