import { Router } from "express";
import { verifyJWT } from "../middlewares/auth.middleware.js";
import {
  createPaymentOrder,
  verifyPayment,
} from "../controllers/payment.controller.js";

const router = Router();

router.use(verifyJWT);

router.route("/create-order").post(createPaymentOrder);
router.route("/verify").post(verifyPayment);

export default router;
