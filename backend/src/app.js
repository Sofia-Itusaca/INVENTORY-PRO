import express from "express";
import cors from "cors";
import helmet from "helmet";
import path from "node:path";
import fs from "node:fs";
import multer from "multer";
import sharp from "sharp";
import { pool } from "./config/db.js";
import { httpError } from "./utils/errors.js";
import movementRoutes from "./routes/movement.routes.js";

const app = express();
const uploadDir = path.resolve(process.env.UPLOAD_DIR || "./uploads");
fs.mkdirSync(uploadDir, { recursive: true });
const maxBytes = Number(process.env.UPLOAD_MAX_MB || 5) * 1024 * 1024;

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(cors({ origin: process.env.FRONTEND_ORIGIN || "http://localhost:5173" }));
app.use(express.json({ limit: "1mb" }));
app.use("/uploads", express.static(uploadDir));

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: maxBytes, files: 1 }
});

const asyncRoute = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

app.get("/api/v1/health", (_req, res) => res.json({ status: "ok", service: "inventory-api" }));

// Dashboard
app.get("/api/v1/dashboard/summary", asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`
    SELECT
      COUNT(*) FILTER (WHERE is_active) AS total_products,
      COUNT(DISTINCT category_id) FILTER (WHERE is_active) AS total_categories,
      COALESCE(SUM(stock_quantity) FILTER (WHERE is_active), 0) AS total_units,
      COALESCE(SUM(price * stock_quantity) FILTER (WHERE is_active), 0) AS inventory_value,
      COUNT(*) FILTER (WHERE is_active AND stock_quantity <= minimum_stock) AS low_stock,
      COUNT(*) FILTER (WHERE is_active AND stock_quantity = 0) AS out_of_stock
    FROM products
  `);
  res.json(rows[0]);
}));
app.get("/api/v1/dashboard/low-stock", asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`SELECT p.*, c.name AS category_name FROM products p JOIN categories c ON c.id=p.category_id WHERE p.is_active AND p.stock_quantity <= p.minimum_stock ORDER BY p.stock_quantity ASC`);
  res.json(rows);
}));
app.get("/api/v1/dashboard/out-of-stock", asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`SELECT p.*, c.name AS category_name FROM products p JOIN categories c ON c.id=p.category_id WHERE p.is_active AND p.stock_quantity=0 ORDER BY p.name`);
  res.json(rows);
}));
app.get("/api/v1/dashboard/recent-products", asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`SELECT p.*, c.name AS category_name FROM products p JOIN categories c ON c.id=p.category_id WHERE p.is_active ORDER BY p.created_at DESC LIMIT 8`);
  res.json(rows);
}));
app.get("/api/v1/dashboard/category-summary", asyncRoute(async (_req, res) => {
  const { rows } = await pool.query(`SELECT c.id, c.name, COUNT(p.id)::int AS product_count FROM categories c LEFT JOIN products p ON p.category_id=c.id AND p.is_active WHERE c.is_active GROUP BY c.id ORDER BY c.name`);
  res.json(rows);
}));

// Categories
app.get("/api/v1/categories", asyncRoute(async (req, res) => {
  const inactive = req.query.includeInactive === "true";
  const { rows } = await pool.query(
    `SELECT c.*, COUNT(p.id)::int AS active_products FROM categories c LEFT JOIN products p ON p.category_id=c.id AND p.is_active GROUP BY c.id ${inactive ? "" : "HAVING c.is_active = TRUE"} ORDER BY c.name`
  );
  res.json(rows);
}));
app.get("/api/v1/categories/:id", asyncRoute(async (req, res) => {
  const { rows } = await pool.query("SELECT * FROM categories WHERE id=$1", [req.params.id]);
  if (!rows[0]) throw httpError(404, "Categoría no encontrada.");
  res.json(rows[0]);
}));
app.post("/api/v1/categories", asyncRoute(async (req, res) => {
  const name = String(req.body.name || "").trim();
  if (!name || name.length > 100) throw httpError(400, "El nombre es obligatorio y debe tener máximo 100 caracteres.");
  const { rows } = await pool.query("INSERT INTO categories(name, description) VALUES($1,$2) RETURNING *", [name, req.body.description || null]);
  res.status(201).json(rows[0]);
}));
app.put("/api/v1/categories/:id", asyncRoute(async (req, res) => {
  const name = String(req.body.name || "").trim();
  if (!name || name.length > 100) throw httpError(400, "El nombre es obligatorio y debe tener máximo 100 caracteres.");
  const { rows } = await pool.query("UPDATE categories SET name=$1, description=$2 WHERE id=$3 RETURNING *", [name, req.body.description || null, req.params.id]);
  if (!rows[0]) throw httpError(404, "Categoría no encontrada.");
  res.json(rows[0]);
}));
app.patch("/api/v1/categories/:id/deactivate", asyncRoute(async (req, res) => {
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const category = await client.query("SELECT * FROM categories WHERE id=$1 FOR UPDATE", [req.params.id]);
    if (!category.rows[0]) throw httpError(404, "Categoría no encontrada.");
    const products = await client.query("SELECT COUNT(*)::int AS total FROM products WHERE category_id=$1 AND is_active", [req.params.id]);
    if (products.rows[0].total > 0) throw httpError(409, "No se puede desactivar: la categoría tiene productos activos.");
    const result = await client.query("UPDATE categories SET is_active=FALSE WHERE id=$1 RETURNING *", [req.params.id]);
    await client.query("COMMIT");
    res.json(result.rows[0]);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally { client.release(); }
}));

app.patch("/api/v1/categories/:id/reactivate", asyncRoute(async (req, res) => {
  const { rows } = await pool.query(
      `UPDATE categories
      SET is_active = TRUE, updated_at = NOW()
      WHERE id = $1 AND is_active = FALSE
      RETURNING *`,
    [req.params.id]
  );

  if (!rows[0]) {
    throw httpError(404, "Categoría inactiva no encontrada.");
  }

  res.json(rows[0]);
}));

// Products
app.get("/api/v1/products", asyncRoute(async (req, res) => {
  const search = `%${String(req.query.search || "").trim()}%`;
  const categoryId = req.query.categoryId || null;
  const { rows } = await pool.query(`
    SELECT p.*, c.name AS category_name FROM products p
    JOIN categories c ON c.id=p.category_id
    WHERE p.is_active = TRUE AND (p.name ILIKE $1 OR p.sku ILIKE $1)
      AND ($2::bigint IS NULL OR p.category_id=$2)
    ORDER BY p.created_at DESC
  `, [search, categoryId]);
  res.json(rows);
}));
app.get("/api/v1/products/inactive", asyncRoute(async (_req, res) => {
  const { rows } = await pool.query("SELECT p.*, c.name AS category_name FROM products p JOIN categories c ON c.id=p.category_id WHERE p.is_active=FALSE ORDER BY p.updated_at DESC");
  res.json(rows);
}));
app.get("/api/v1/products/:id", asyncRoute(async (req, res) => {
  const { rows } = await pool.query("SELECT p.*, c.name AS category_name FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id=$1", [req.params.id]);
  if (!rows[0]) throw httpError(404, "Producto no encontrado.");
  res.json(rows[0]);
}));
app.post("/api/v1/products", asyncRoute(async (req, res) => {
  const {
    name,
    category_id,
    price = 0,
    minimum_stock = 0,
    description = null
  } = req.body;

  if ("stock_quantity" in req.body) {
    throw httpError(
      400,
      "El stock no se modifica al crear productos. Registre una entrada mediante movimientos de inventario."
    );
  }

  if (!String(name || "").trim()) {
    throw httpError(400, "El nombre del producto es obligatorio.");
  }

  if (!Number.isInteger(Number(minimum_stock)) || Number(minimum_stock) < 0) {
    throw httpError(400, "El stock mínimo debe ser un entero no negativo.");
  }

  if (!Number.isFinite(Number(price)) || Number(price) < 0) {
    throw httpError(400, "El precio debe ser un número no negativo.");
  }

  const category = await pool.query(
    "SELECT id FROM categories WHERE id=$1 AND is_active=TRUE",
    [category_id]
  );

  if (!category.rows[0]) {
    throw httpError(400, "Debe seleccionar una categoría activa.");
  }

  const { rows } = await pool.query(
    `INSERT INTO products(
      category_id, sku, name, description, price,
      stock_quantity, minimum_stock
    )
    VALUES($1, NULL, $2, $3, $4, 0, $5)
    RETURNING *`,
    [
      category_id,
      String(name).trim(),
      description,
      price,
      minimum_stock
    ]
  );

  res.status(201).json(rows[0]);
}));
app.put("/api/v1/products/:id", asyncRoute(async (req, res) => {
  if ("stock_quantity" in req.body || "sku" in req.body) throw httpError(400, "No se permite modificar SKU ni stock desde la edición general.");
  const { name, category_id, price, minimum_stock, description } = req.body;
  if (!String(name || "").trim()) throw httpError(400, "El nombre del producto es obligatorio.");
  if (!Number.isFinite(Number(price)) || Number(price) < 0) throw httpError(400, "El precio debe ser no negativo.");
  if (!Number.isInteger(Number(minimum_stock)) || Number(minimum_stock) < 0) throw httpError(400, "El stock mínimo debe ser un entero no negativo.");
  const category = await pool.query("SELECT id FROM categories WHERE id=$1 AND is_active=TRUE", [category_id]);
  if (!category.rows[0]) throw httpError(400, "Debe seleccionar una categoría activa.");
  const { rows } = await pool.query(
    `UPDATE products SET category_id=$1, name=$2, description=$3, price=$4, minimum_stock=$5 WHERE id=$6 RETURNING *`,
    [category_id, String(name).trim(), description || null, price, minimum_stock, req.params.id]
  );
  if (!rows[0]) throw httpError(404, "Producto no encontrado.");
  res.json(rows[0]);
}));
app.patch("/api/v1/products/:id/deactivate", asyncRoute(async (req, res) => {
  const { rows } = await pool.query("UPDATE products SET is_active=FALSE WHERE id=$1 AND is_active=TRUE RETURNING *", [req.params.id]);
  if (!rows[0]) throw httpError(404, "Producto activo no encontrado.");
  res.json(rows[0]);
}));
app.patch("/api/v1/products/:id/reactivate", asyncRoute(async (req, res) => {
  const { rows } = await pool.query(
    `UPDATE products p SET is_active=TRUE FROM categories c WHERE p.id=$1 AND p.category_id=c.id AND p.is_active=FALSE AND c.is_active=TRUE RETURNING p.*`,
    [req.params.id]
  );
  if (!rows[0]) throw httpError(409, "No se pudo reactivar: verifica que el producto esté inactivo y su categoría activa.");
  res.json(rows[0]);
}));

app.post("/api/v1/products/:id/image", upload.single("image"), asyncRoute(async (req, res) => {
  if (!req.file) throw httpError(400, "Selecciona una imagen.");
  const metadata = await sharp(req.file.buffer).metadata();
  if (!["jpeg", "png", "webp"].includes(metadata.format)) throw httpError(400, "Formato permitido: JPG, PNG o WEBP.");
  const filename = `product-${req.params.id}-${Date.now()}.webp`;
  const target = path.join(uploadDir, filename);
  await sharp(req.file.buffer).rotate().resize({ width: 1200, height: 1200, fit: "inside", withoutEnlargement: true }).webp({ quality: 72, effort: 5 }).toFile(target);
  const relativePath = `/uploads/${filename}`;
  const { rows } = await pool.query("UPDATE products SET image_path=$1 WHERE id=$2 RETURNING *", [relativePath, req.params.id]);
  if (!rows[0]) { fs.unlinkSync(target); throw httpError(404, "Producto no encontrado."); }
  res.json(rows[0]);
}));
app.delete("/api/v1/products/:id/image", asyncRoute(async (req, res) => {
  const { rows } = await pool.query("UPDATE products SET image_path=NULL WHERE id=$1 RETURNING *", [req.params.id]);
  if (!rows[0]) throw httpError(404, "Producto no encontrado.");
  res.json(rows[0]);
}));

// Inventory read-only in V1.
app.get("/api/v1/inventory", asyncRoute(async (_req, res) => {
  const { rows } = await pool.query("SELECT p.id,p.sku,p.name,p.stock_quantity,p.minimum_stock,p.price,c.name AS category_name FROM products p JOIN categories c ON c.id=p.category_id WHERE p.is_active ORDER BY p.name");
  res.json(rows);
}));
app.get("/api/v1/inventory/:productId", asyncRoute(async (req, res) => {
  const { rows } = await pool.query("SELECT p.id,p.sku,p.name,p.stock_quantity,p.minimum_stock,p.price,c.name AS category_name FROM products p JOIN categories c ON c.id=p.category_id WHERE p.id=$1 AND p.is_active", [req.params.productId]);
  if (!rows[0]) throw httpError(404, "Producto activo no encontrado.");
  res.json(rows[0]);
}));

app.use("/api/v2/movements", movementRoutes);

app.use((err, _req, res, _next) => {
  if (err instanceof multer.MulterError && err.code === "LIMIT_FILE_SIZE") {
    return res.status(413).json({ error: `La imagen supera el límite de ${process.env.UPLOAD_MAX_MB || 5} MB.` });
  }
  const status = err.status || (err.code === "23505" ? 409 : 500);
  const message = err.code === "23505" ? "Ya existe un registro con ese nombre o código." : (status === 500 ? "Error interno del servidor." : err.message);
  res.status(status).json({ error: message });
});

export default app;
