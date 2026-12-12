import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import {
  getMyBookings,
  cancelBooking,
} from "../controllers/booking.controller.js";

const router = Router();

// All booking endpoints are protected
router.use(verifyJWT);

router.route("/me").get(getMyBookings);
router.route("/:id/cancel").post(cancelBooking);

export default router;
