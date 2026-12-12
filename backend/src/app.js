import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import { ApiError } from "./utils/ApiErrors.js";

const app = express();

app.use(
  cors({
    origin: process.env.CORS_ORIGIN || "http://localhost:5173",
    credentials: true,
  })
);

app.use(express.json({ limit: "16kb" }));
app.use(express.urlencoded({ extended: true, limit: "16kb" }));
app.use(express.static("public"));
app.use(cookieParser());

// Routes
import healthcheckRouter from "./routes/healthcheck.routes.js";
import authRouter from "./routes/auth.routes.js";
import eventRouter from "./routes/event.routes.js";
import bookingRouter from "./routes/booking.routes.js";
import paymentRouter from "./routes/payment.routes.js";

app.use("/api/healthcheck", healthcheckRouter);
app.use("/api/auth", authRouter);
app.use("/api/events", eventRouter);
app.use("/api/bookings", bookingRouter);
app.use("/api/payments", paymentRouter);

// Global error handler returning consistent ApiError JSON responses
app.use((err, _, res, _next) => {
  if (err instanceof ApiError) {
    return res.status(err.statusCode).json({
      statusCode: err.statusCode,
      data: null,
      message: err.message,
      success: false,
      errors: err.errors,
    });
  }

  if (err?.code === 11000) {
    return res.status(409).json({
      statusCode: 409,
      data: null,
      message: "Duplicate value violates unique constraint",
      success: false,
      errors: [],
    });
  }

  const statusCode = err.statusCode || 500;
  return res.status(statusCode).json({
    statusCode,
    data: null,
    message: err.message || "Internal server error",
    success: false,
    errors: [],
  });
});

export { app };
