import mongoose from "mongoose";
import { DB_NAME } from "../constants.js";

// Database connection
const connectDB = async () => {
  try {
    const mongoUrl = process.env.MONGODB_URL || "mongodb://127.0.0.1:27017";
    const connectionInstance = await mongoose.connect(mongoUrl, {
      dbName: DB_NAME,
    });
    console.log(`MongoDB connected !! DB host ${connectionInstance.connection.host}`);
  } catch (error) {
    console.log("ERROR: ", error);
    process.exit(1);
  }
};

export { connectDB };
