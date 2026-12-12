import mongoose, { Schema } from "mongoose";

const bookingSchema = new Schema(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    event: {
      type: Schema.Types.ObjectId,
      ref: "Event",
      required: true,
      index: true,
    },
    tickets: {
      type: Number,
      required: true,
      min: [1, "At least 1 ticket must be booked"],
      validate: {
        validator: Number.isInteger,
        message: "Tickets must be a whole number",
      },
    },
    totalPrice: {
      type: Number,
      required: true,
      min: [0, "Total price cannot be negative"],
    },
    bookedAt: {
      type: Date,
      default: Date.now,
    },
    status: {
      type: String,
      enum: ["confirmed", "cancelled"],
      default: "confirmed",
    },
    payment: {
      orderId: { type: String },
      transactionId: { type: String },
      method: { type: String },
      status: { type: String, enum: ["paid", "unpaid"], default: "paid" },
      paidAt: { type: Date },
    },
  },
  { timestamps: true }
);

export const Booking = mongoose.model("Booking", bookingSchema);
