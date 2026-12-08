import { pool } from "../config/db.js";
import { httpError } from "../utils/errors.js";

const ALLOWED_REASONS = {
  ENTRY: ["COMPRA", "DEVOLUCION", "AJUSTE", "OTRO"],
  EXIT: ["VENTA", "DANADO", "VENCIDO", "AJUSTE", "OTRO"]
};

export async function createMovement({
  product_id,
  movement_type,
  quantity,
  reason,
  description = null
}) {
  const productId = String(product_id ?? "").trim();
  const type = String(movement_type ?? "").trim().toUpperCase();
  const movementReason = String(reason ?? "").trim().toUpperCase();

  if (
    !/^[1-9]\d*$/.test(productId) ||
    BigInt(productId) > 9223372036854775807n
  ) {
    throw httpError(400, "El identificador del producto no es válido.");
  }

  if (!["ENTRY", "EXIT"].includes(type)) {
    throw httpError(400, "El tipo debe ser ENTRY o EXIT.");
  }

  if (!Number.isSafeInteger(quantity) ||
      quantity <= 0 ||
      quantity > 2147483647) {
    throw httpError(400, "La cantidad debe ser un entero positivo válido.");
  }

  if (!ALLOWED_REASONS[type].includes(movementReason)) {
    throw httpError(400, "El motivo no corresponde al tipo de movimiento.");
  }

  let movementDescription = null;

  if (description !== null && description !== undefined) {
    if (typeof description !== "string") {
      throw httpError(400, "La descripción debe ser un texto.");
    }

    movementDescription = description.trim() || null;

    if (movementDescription?.length > 1000) {
      throw httpError(400, "La descripción no puede superar 1000 caracteres.");
    }
  }

  const client = await pool.connect();
  let transactionStarted = false;

  try {
    await client.query("BEGIN");
    transactionStarted = true;

    const productResult = await client.query(
      `SELECT
         p.id,
         p.stock_quantity,
         p.is_active AS product_active,
         c.is_active AS category_active
       FROM products p
       JOIN categories c ON c.id = p.category_id
       WHERE p.id = $1
       FOR UPDATE OF p, c`,
      [productId]
    );

    const product = productResult.rows[0];

    if (!product) {
      throw httpError(404, "Producto no encontrado.");
    }

    if (!product.product_active || !product.category_active) {
      throw httpError(409, "No se permiten movimientos de productos o categorías inactivos.");
    }

    const stockBefore = product.stock_quantity;

    if (!Number.isSafeInteger(stockBefore) || stockBefore < 0) {
      throw httpError(500, "El stock actual del producto no es válido.");
    }

    if (type === "EXIT" && quantity > stockBefore) {
      throw httpError(409, "Stock insuficiente para realizar la salida.");
    }

    const stockAfter = type === "ENTRY"
      ? stockBefore + quantity
      : stockBefore - quantity;

    if (!Number.isSafeInteger(stockAfter) || stockAfter > 2147483647) {
      throw httpError(400, "La operación supera el límite permitido de stock.");
    }

    await client.query(
      "UPDATE products SET stock_quantity = $1 WHERE id = $2",
      [stockAfter, productId]
    );

    const movementResult = await client.query(
      `INSERT INTO inventory_movements (
         product_id,
         movement_type,
         quantity,
         reason,
         description,
         stock_before,
         stock_after
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        productId,
        type,
        quantity,
        movementReason,
        movementDescription,
        stockBefore,
        stockAfter
      ]
    );

    await client.query("COMMIT");
    transactionStarted = false;

    return movementResult.rows[0];

  } catch (error) {
    if (transactionStarted) {
      try {
        await client.query("ROLLBACK");
      } catch {
        // Se conserva el error original.
      }
    }

    throw error;

  } finally {
    client.release();
  }
}