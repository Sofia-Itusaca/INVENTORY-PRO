import { pool } from "../config/db.js";
import { httpError } from "../utils/errors.js";
import { createMovement } from "../services/movement.service.js";

export async function registerMovement(req, res) {
  const movement = await createMovement(req.body);
  res.status(201).json({
    message: "Movimiento registrado correctamente.",
    data: movement
  });
}

export async function getMovements(req, res) {
  const { product_id, movement_type, limit = "50", offset = "0" } = req.query;

  const parsedLimit = Number(limit);
  const parsedOffset = Number(offset);

  if (!Number.isInteger(parsedLimit) || parsedLimit < 1 || parsedLimit > 100) {
    throw httpError(400, "El límite debe estar entre 1 y 100.");
  }

  if (!Number.isInteger(parsedOffset) || parsedOffset < 0) {
    throw httpError(400, "El desplazamiento no es válido.");
  }

  if (movement_type && !["ENTRY", "EXIT"].includes(movement_type.toUpperCase())) {
    throw httpError(400, "El tipo de movimiento no es válido.");
  }

  const productId = product_id || null;

  if (productId !== null && !/^[1-9]\d*$/.test(productId)) {
    throw httpError(400, "El identificador del producto no es válido.");
  }

  const { rows } = await pool.query(
    `SELECT
       m.*,
       p.sku,
       p.name AS product_name
     FROM inventory_movements m
     JOIN products p ON p.id = m.product_id
     WHERE ($1::bigint IS NULL OR m.product_id = $1)
       AND ($2::text IS NULL OR m.movement_type = $2)
     ORDER BY m.created_at DESC, m.id DESC
     LIMIT $3 OFFSET $4`,
    [
      productId,
      movement_type ? movement_type.toUpperCase() : null,
      parsedLimit,
      parsedOffset
    ]
  );

  res.json(rows);
}

export async function getMovementById(req, res) {
  const id = String(req.params.id);

  if (!/^[1-9]\d*$/.test(id)) {
    throw httpError(400, "El identificador del movimiento no es válido.");
  }

  const { rows } = await pool.query(
    `SELECT
       m.*,
       p.sku,
       p.name AS product_name
     FROM inventory_movements m
     JOIN products p ON p.id = m.product_id
     WHERE m.id = $1`,
    [id]
  );

  if (!rows[0]) {
    throw httpError(404, "Movimiento no encontrado.");
  }

  res.json(rows[0]);
}