import { Router } from "express";
import {
  registerMovement,
  getMovements,
  getMovementById
} from "../controllers/movement.controller.js";

const router = Router();

const asyncRoute = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

router.post("/", asyncRoute(registerMovement));
router.get("/", asyncRoute(getMovements));
router.get("/:id", asyncRoute(getMovementById));

export default router;