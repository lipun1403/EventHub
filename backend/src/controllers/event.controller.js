import crypto from "node:crypto";
import { isValidObjectId } from "mongoose";
import { asyncHandler } from "../utils/asyncHandler.js";
import { ApiError } from "../utils/ApiErrors.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { Event } from "../models/event.model.js";

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function generateUniqueEventCode(category) {
  const prefix = category
    .replace(/[^a-zA-Z0-9]/g, "")
    .toUpperCase()
    .slice(0, 4)
    .padEnd(3, "X");

  for (let attempt = 0; attempt < 10; attempt += 1) {
    const suffix = crypto.randomBytes(3).toString("hex").toUpperCase();
    const candidate = `${prefix}-${suffix}`;
    const exists = await Event.exists({ eventCode: candidate });
    if (!exists) {
      return candidate;
    }
  }

  throw new ApiError(500, "Unable to generate a unique event code");
}

const createEvent = asyncHandler(async (req, res) => {
  const {
    name,
    venue,
    category,
    dateTime,
    ticketPrice,
    seatsAvailable,
    description = "",
  } = req.body;

  if (
    [name, venue, category].some(
      (field) => typeof field !== "string" || field.trim() === ""
    )
  ) {
    throw new ApiError(400, "name, venue, and category are required");
  }

  const parsedDate = new Date(dateTime);
  if (!dateTime || Number.isNaN(parsedDate.getTime())) {
    throw new ApiError(400, "Valid event dateTime is required");
  }

  const price = Number(ticketPrice);
  if (ticketPrice === undefined || Number.isNaN(price) || price < 0) {
    throw new ApiError(400, "ticketPrice must be a non-negative number");
  }

  const seats = Number(seatsAvailable);
  if (
    seatsAvailable === undefined ||
    !Number.isInteger(seats) ||
    seats < 0
  ) {
    throw new ApiError(400, "seatsAvailable must be a non-negative integer");
  }

  const normalizedCategory = category.trim().toLowerCase();
  const generatedCode = await generateUniqueEventCode(normalizedCategory);

  const event = await Event.create({
    eventCode: generatedCode,
    name: name.trim(),
    venue: venue.trim(),
    category: normalizedCategory,
    dateTime: parsedDate,
    ticketPrice: price,
    seatsAvailable: seats,
    description: typeof description === "string" ? description.trim() : "",
    createdBy: req.user._id,
  });

  return res
    .status(201)
    .json(new ApiResponse(201, event, "Event created successfully"));
});

const getUpcomingEvents = asyncHandler(async (_, res) => {
  const events = await Event.find({ dateTime: { $gt: new Date() } }).sort({
    dateTime: 1,
  });

  return res
    .status(200)
    .json(new ApiResponse(200, events, "Upcoming events fetched successfully"));
});

const searchEvents = asyncHandler(async (req, res) => {
  const {
    eventCode,
    name,
    venue,
    category,
    startDate,
    endDate,
    minPrice,
    maxPrice,
    includePast,
  } = req.query;

  const filter = {};

  if (eventCode && eventCode.trim()) {
    filter.eventCode = { $regex: escapeRegex(eventCode.trim()), $options: "i" };
  }

  if (name && name.trim()) {
    filter.name = { $regex: escapeRegex(name.trim()), $options: "i" };
  }

  if (venue && venue.trim()) {
    filter.venue = { $regex: escapeRegex(venue.trim()), $options: "i" };
  }

  if (category && category.trim() && category.trim().toLowerCase() !== "all") {
    filter.category = category.trim().toLowerCase();
  }

  if (startDate || endDate) {
    filter.dateTime = {};
    if (startDate) {
      const start = new Date(startDate);
      if (Number.isNaN(start.getTime())) {
        throw new ApiError(400, "Invalid startDate format");
      }
      filter.dateTime.$gte = start;
    }
    if (endDate) {
      const end = new Date(endDate);
      if (Number.isNaN(end.getTime())) {
        throw new ApiError(400, "Invalid endDate format");
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(endDate.trim())) {
        end.setUTCHours(23, 59, 59, 999);
      }
      filter.dateTime.$lte = end;
    }
  } else if (includePast !== "true") {
    filter.dateTime = { $gt: new Date() };
  }

  if (minPrice !== undefined && minPrice !== "") {
    const min = Number(minPrice);
    if (Number.isNaN(min) || min < 0) {
      throw new ApiError(400, "Invalid minPrice value");
    }
    filter.ticketPrice = { ...filter.ticketPrice, $gte: min };
  }

  if (maxPrice !== undefined && maxPrice !== "") {
    const max = Number(maxPrice);
    if (Number.isNaN(max) || max < 0) {
      throw new ApiError(400, "Invalid maxPrice value");
    }
    filter.ticketPrice = { ...filter.ticketPrice, $lte: max };
  }

  const events = await Event.find(filter).sort({ dateTime: 1 });

  return res
    .status(200)
    .json(new ApiResponse(200, events, "Events search completed successfully"));
});

const updateEvent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, "Invalid event ID");
  }

  const event = await Event.findById(id);
  if (!event) {
    throw new ApiError(404, "Event not found");
  }

  const {
    eventCode,
    name,
    venue,
    category,
    dateTime,
    ticketPrice,
    seatsAvailable,
    description,
  } = req.body;

  const updates = {};

  if (eventCode !== undefined) {
    if (typeof eventCode !== "string" || eventCode.trim() === "") {
      throw new ApiError(400, "eventCode cannot be empty");
    }
    const normalizedCode = eventCode.trim().toUpperCase();
    const conflict = await Event.findOne({
      eventCode: normalizedCode,
      _id: { $ne: id },
    });
    if (conflict) {
      throw new ApiError(
        409,
        `Event code "${normalizedCode}" already exists`
      );
    }
    updates.eventCode = normalizedCode;
  }

  if (name !== undefined) {
    if (typeof name !== "string" || name.trim() === "") {
      throw new ApiError(400, "Event name cannot be empty");
    }
    updates.name = name.trim();
  }

  if (venue !== undefined) {
    if (typeof venue !== "string" || venue.trim() === "") {
      throw new ApiError(400, "Venue cannot be empty");
    }
    updates.venue = venue.trim();
  }

  if (category !== undefined) {
    if (typeof category !== "string" || category.trim() === "") {
      throw new ApiError(400, "Category cannot be empty");
    }
    updates.category = category.trim().toLowerCase();
  }

  if (dateTime !== undefined) {
    const parsedDate = new Date(dateTime);
    if (Number.isNaN(parsedDate.getTime())) {
      throw new ApiError(400, "Invalid dateTime value");
    }
    updates.dateTime = parsedDate;
  }

  if (ticketPrice !== undefined) {
    const price = Number(ticketPrice);
    if (Number.isNaN(price) || price < 0) {
      throw new ApiError(400, "ticketPrice must be a non-negative number");
    }
    updates.ticketPrice = price;
  }

  if (seatsAvailable !== undefined) {
    const seats = Number(seatsAvailable);
    if (!Number.isInteger(seats) || seats < 0) {
      throw new ApiError(400, "seatsAvailable must be a non-negative integer");
    }
    updates.seatsAvailable = seats;
  }

  if (description !== undefined) {
    updates.description =
      typeof description === "string" ? description.trim() : "";
  }

  const updatedEvent = await Event.findByIdAndUpdate(
    id,
    { $set: updates },
    { new: true, runValidators: true }
  );

  return res
    .status(200)
    .json(new ApiResponse(200, updatedEvent, "Event updated successfully"));
});

const deleteEvent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, "Invalid event ID");
  }

  const deletedEvent = await Event.findByIdAndDelete(id);
  if (!deletedEvent) {
    throw new ApiError(404, "Event not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, deletedEvent, "Event deleted successfully"));
});

const addSeatsToEvent = asyncHandler(async (req, res) => {
  const { id } = req.params;
  if (!isValidObjectId(id)) {
    throw new ApiError(400, "Invalid event ID");
  }

  const { seats } = req.body;
  if (typeof seats !== "number" || !Number.isInteger(seats) || seats < 1) {
    throw new ApiError(400, "Seats to add must be a whole number of at least 1");
  }

  const updatedEvent = await Event.findByIdAndUpdate(
    id,
    { $inc: { seatsAvailable: seats } },
    { new: true }
  );

  if (!updatedEvent) {
    throw new ApiError(404, "Event not found");
  }

  return res
    .status(200)
    .json(new ApiResponse(200, updatedEvent, "Seats added successfully"));
});

const getManagedEvents = asyncHandler(async (req, res) => {
  const scope = req.query.scope === "mine" ? "mine" : "all";
  const matchStage =
    scope === "mine" ? { createdBy: req.user._id } : {};

  const eventsWithMetadata = await Event.aggregate([
    { $match: matchStage },
    { $sort: { dateTime: 1 } },
    {
      $lookup: {
        from: "bookings",
        localField: "_id",
        foreignField: "event",
        as: "bookings",
      },
    },
    {
      $addFields: {
        confirmedBookingsList: {
          $filter: {
            input: "$bookings",
            as: "b",
            cond: { $eq: ["$$b.status", "confirmed"] },
          },
        },
        cancelledBookingsList: {
          $filter: {
            input: "$bookings",
            as: "b",
            cond: { $eq: ["$$b.status", "cancelled"] },
          },
        },
      },
    },
    {
      $addFields: {
        confirmedBookings: { $size: "$confirmedBookingsList" },
        cancelledBookings: { $size: "$cancelledBookingsList" },
        ticketsSold: { $sum: "$confirmedBookingsList.tickets" },
        totalRevenue: { $sum: "$confirmedBookingsList.totalPrice" },
        isCreatedByMe: { $eq: ["$createdBy", req.user._id] },
      },
    },
    {
      $addFields: {
        totalCapacity: { $add: ["$seatsAvailable", "$ticketsSold"] },
      },
    },
    {
      $project: {
        bookings: 0,
        confirmedBookingsList: 0,
        cancelledBookingsList: 0,
      },
    },
  ]);

  const summary = eventsWithMetadata.reduce(
    (acc, ev) => {
      acc.totalEvents += 1;
      if (new Date(ev.dateTime) > new Date()) acc.upcomingEvents += 1;
      else acc.pastEvents += 1;
      acc.totalSeatsAvailable += ev.seatsAvailable;
      acc.totalTicketsSold += ev.ticketsSold;
      acc.totalRevenue = Number((acc.totalRevenue + ev.totalRevenue).toFixed(2));
      return acc;
    },
    {
      totalEvents: 0,
      upcomingEvents: 0,
      pastEvents: 0,
      totalSeatsAvailable: 0,
      totalTicketsSold: 0,
      totalRevenue: 0,
    }
  );

  return res.status(200).json(
    new ApiResponse(
      200,
      { events: eventsWithMetadata, summary },
      "Managed events metadata fetched successfully"
    )
  );
});

export {
  createEvent,
  getUpcomingEvents,
  searchEvents,
  updateEvent,
  deleteEvent,
  addSeatsToEvent,
  getManagedEvents,
};
