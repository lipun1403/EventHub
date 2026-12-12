import "dotenv/config";
import mongoose from "mongoose";
import { connectDB } from "./index.js";
import { User } from "../models/user.model.js";
import { Event } from "../models/event.model.js";

async function seedDatabase() {
  await connectDB();

  let admin = await User.findOne({ email: "admin@eventhub.dev" });
  if (!admin) {
    admin = await User.create({
      fullName: "EventHub Admin",
      username: "admin",
      email: "admin@eventhub.dev",
      password: "Admin@123",
      role: "admin",
    });
  }

  let demoUser = await User.findOne({ email: "user@eventhub.dev" });
  if (!demoUser) {
    demoUser = await User.create({
      fullName: "Demo User",
      username: "demouser",
      email: "user@eventhub.dev",
      password: "User@123",
      role: "user",
    });
  }

  const now = Date.now();
  const sampleEvents = [
    {
      eventCode: "CONC-101",
      name: "Midnight Indie & Synth Live",
      venue: "Orion Amphitheatre, Bengaluru",
      category: "concert",
      dateTime: new Date(now + 5 * 24 * 60 * 60 * 1000),
      ticketPrice: 49,
      seatsAvailable: 120,
      description: "An open-air live concert featuring indie and synthwave artists.",
      createdBy: admin._id,
    },
    {
      eventCode: "CONF-202",
      name: "Full-Stack & AI Engineering Summit",
      venue: "Hyderabad Tech Convention Center",
      category: "conference",
      dateTime: new Date(now + 12 * 24 * 60 * 60 * 1000),
      ticketPrice: 149,
      seatsAvailable: 250,
      description: "Hands-on workshops, system design talks, and AI developer panels.",
      createdBy: admin._id,
    },
    {
      eventCode: "SPRT-303",
      name: "Premier City Football Derby",
      venue: "National Sports Arena, Mumbai",
      category: "sports",
      dateTime: new Date(now + 8 * 24 * 60 * 60 * 1000),
      ticketPrice: 75,
      seatsAvailable: 40,
      description: "High-stakes evening derby match under stadium floodlights.",
      createdBy: admin._id,
    },
    {
      eventCode: "THTR-404",
      name: "The Glass Menagerie",
      venue: "Prithvi Heritage Theatre, Mumbai",
      category: "theatre",
      dateTime: new Date(now + 18 * 24 * 60 * 60 * 1000),
      ticketPrice: 35,
      seatsAvailable: 0,
      description: "Classic stage drama performed by the National Repertory Company.",
      createdBy: admin._id,
    },
  ];

  for (const item of sampleEvents) {
    await Event.findOneAndUpdate(
      { eventCode: item.eventCode },
      { $setOnInsert: item },
      { upsert: true, new: true }
    );
  }

  console.log("Seed completed successfully.");
  await mongoose.connection.close();
}

seedDatabase().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
