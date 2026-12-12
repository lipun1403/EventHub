import mongoose, { Schema } from "mongoose";

const eventSchema = new Schema(
  {
    eventCode: {
      type: String,
      required: [true, "Event code is required"],
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    name: {
      type: String,
      required: [true, "Event name is required"],
      trim: true,
      index: true,
    },
    venue: {
      type: String,
      required: [true, "Venue is required"],
      trim: true,
      index: true,
    },
    category: {
      type: String,
      required: [true, "Category is required"],
      lowercase: true,
      trim: true,
      index: true,
    },
    dateTime: {
      type: Date,
      required: [true, "Event date and time is required"],
      index: true,
    },
    ticketPrice: {
      type: Number,
      required: [true, "Ticket price is required"],
      min: [0, "Ticket price cannot be negative"],
    },
    seatsAvailable: {
      type: Number,
      required: [true, "Seats available is required"],
      min: [0, "Seats available cannot be negative"],
      validate: {
        validator: Number.isInteger,
        message: "Seats available must be a whole number",
      },
    },
    description: {
      type: String,
      trim: true,
      default: "",
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
  },
  { timestamps: true }
);

export const Event = mongoose.model("Event", eventSchema);
