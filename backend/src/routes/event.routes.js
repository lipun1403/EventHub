import { Router } from "express";
import { verifyJWT, verifyAdmin } from "../middlewares/auth.middleware.js";
import {
  createEvent,
  getUpcomingEvents,
  searchEvents,
  updateEvent,
  deleteEvent,
  addSeatsToEvent,
  getManagedEvents,
} from "../controllers/event.controller.js";
import { bookTickets } from "../controllers/booking.controller.js";

const router = Router();

// All event endpoints are protected
router.use(verifyJWT);

router.route("/search").get(searchEvents);
router.route("/managed").get(verifyAdmin, getManagedEvents);

router
  .route("/")
  .get(getUpcomingEvents)
  .post(verifyAdmin, createEvent);

router
  .route("/:id")
  .put(verifyAdmin, updateEvent)
  .delete(verifyAdmin, deleteEvent);

router.route("/:id/book").post(bookTickets);
router.route("/:id/add-seats").post(verifyAdmin, addSeatsToEvent);

export default router;
