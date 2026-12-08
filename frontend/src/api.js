const API = "/api/v1";

async function request(path, options = {}, base = API) {
  const isForm = options.body instanceof FormData;
  let response;
  try {
    response = await fetch(`${base}${path}`, {
      ...options,
      headers: {
        ...(isForm ? {} : { "Content-Type": "application/json" }),
        ...options.headers,
      },
    });
  } catch {
    throw new Error("No se pudo conectar con el servidor. Comprueba que INVENTORY PRO esté ejecutándose.");
  }

  const raw = await response.text();
  let data = {};
  try { data = raw ? JSON.parse(raw) : {}; } catch { /* Nginx puede responder HTML */ }

  if (!response.ok) {
    if (response.status === 413) {
      throw new Error("No se pudo subir la fotografía: el servidor rechazó el archivo por superar el límite de carga. El límite de la aplicación es 5 MB; selecciona una imagen más pequeña o comprímela.");
    }
    if (response.status === 400) {
      throw new Error(data.error || data.message || "Solicitud no válida. Revisa los campos ingresados.");
    }
    if (response.status === 404) {
      throw new Error(data.error || data.message || "No se encontró el registro solicitado.");
    }
    if (response.status === 409) {
      throw new Error(data.error || data.message || "No se pudo guardar porque existe un registro duplicado o un conflicto.");
    }
    if (response.status >= 500) {
      throw new Error(data.error || data.message || "El servidor encontró un problema interno. Revisa los registros del backend.");
    }
    throw new Error(data.error || data.message || `La operación falló (HTTP ${response.status}).`);
  }
  return data;
}

const json = (method, body) => ({ method, body: JSON.stringify(body) });

export const api = {
  summary: () => request("/dashboard/summary"),
  lowStock: () => request("/dashboard/low-stock"),
  outOfStock: () => request("/dashboard/out-of-stock"),
  recentProducts: () => request("/dashboard/recent-products"),
  categorySummary: () => request("/dashboard/category-summary"),

  products: (search = "", categoryId = "") => {
    const q = new URLSearchParams();
    if (search) q.set("search", search);
    if (categoryId) q.set("categoryId", categoryId);
    return request(`/products${q.size ? `?${q}` : ""}`);
  },
  inactiveProducts: () => request("/products/inactive"),
  product: (id) => request(`/products/${id}`),
  createProduct: (data) => request("/products", json("POST", data)),
  updateProduct: (id, data) => request(`/products/${id}`, json("PUT", data)),
  deactivateProduct: (id) => request(`/products/${id}/deactivate`, { method: "PATCH" }),
  reactivateProduct: (id) => request(`/products/${id}/reactivate`, { method: "PATCH" }),
  uploadProductImage: (id, file) => {
    const form = new FormData();
    form.append("image", file);
    return request(`/products/${id}/image`, { method: "POST", body: form });
  },
  deleteProductImage: (id) => request(`/products/${id}/image`, { method: "DELETE" }),

  categories: (includeInactive = false) =>
    request(`/categories${includeInactive ? "?includeInactive=true" : ""}`),
  category: (id) => request(`/categories/${id}`),
  createCategory: (data) => request("/categories", json("POST", data)),
  updateCategory: (id, data) => request(`/categories/${id}`, json("PUT", data)),
  deactivateCategory: (id) => request(`/categories/${id}/deactivate`, { method: "PATCH" }),
  reactivateCategory: (id) => request(`/categories/${id}/reactivate`, { method: "PATCH" }),
  inventory: () => request("/inventory"),
    // Movimientos de inventario - API V2
  movements: (filters = {}) => {
    const q = new URLSearchParams();

    if (filters.product_id) q.set("product_id", filters.product_id);
    if (filters.movement_type) q.set("movement_type", filters.movement_type);

    q.set("limit", filters.limit ?? "50");
    q.set("offset", filters.offset ?? "0");

    return request(
      `/movements?${q.toString()}`,
      {},
      "/api/v2"
    );
  },

  createMovement: (data) =>
    request("/movements", json("POST", data), "/api/v2"),
};
