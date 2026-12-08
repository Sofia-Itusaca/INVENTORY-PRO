import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api";
import "./styles.css";

const money = (n) => `S/ ${Number(n || 0).toFixed(2)}`;
const errText = (e) => e?.message || "Ocurrió un error.";
const imageUrl = (p) => p?.image_path ? p.image_path : "";

function Modal({ title, onClose, children }) {
  return <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
    <section className="modal">
      <div className="modal-head"><h2>{title}</h2><button className="icon-btn" onClick={onClose}>×</button></div>
      {children}
    </section>
  </div>;
}

function Field({ label, children }) {
  return <label className="field"><span>{label}</span>{children}</label>;
}

function ProductForm({ initial, categories, onSave, onClose, onNotify }) {
  const [form, setForm] = useState({
    name: initial?.name || "", category_id: initial?.category_id || "",
    description: initial?.description || "", price: initial?.price ?? "",
    minimum_stock: initial?.minimum_stock ?? 0,
  });
  const [file, setFile] = useState(null);
  const [busy, setBusy] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  async function submit(e) {
    e.preventDefault(); setBusy(true);
    try {
      const payload = {
        name: form.name,
        category_id: Number(form.category_id),
        description: form.description,
        price: Number(form.price),
        minimum_stock: Number(form.minimum_stock),
      };
      if (file && file.size > 5 * 1024 * 1024) {
        throw new Error("No se pudo adjuntar la fotografía: pesa más de 5 MB. Reduce su tamaño e inténtalo nuevamente.");
      }
      await onSave(payload, file);
    } catch (e) { onNotify(errText(e), "error"); }
    finally { setBusy(false); }
  }
  return <form onSubmit={submit} className="form-grid">
    <Field label="Nombre *"><input required maxLength="150" value={form.name} onChange={e=>set("name",e.target.value)} /></Field>
    <Field label="Categoría *"><select required value={form.category_id} onChange={e=>set("category_id",e.target.value)}>
      <option value="">Selecciona una categoría</option>{categories.filter(c=>c.is_active).map(c=><option key={c.id} value={c.id}>{c.name}</option>)}
    </select></Field>
    <Field label="Precio (S/) *"><input required type="number" min="0" step="0.01" value={form.price} onChange={e=>set("price",e.target.value)} /></Field>
    <div className="notice">
      El stock se administra exclusivamente mediante movimientos de inventario.
      Los productos nuevos se crean con stock inicial de 0.
    </div>
    <Field label="Stock mínimo *"><input required type="number" min="0" step="1" value={form.minimum_stock} onChange={e=>set("minimum_stock",e.target.value)} /></Field>
    <Field label="Descripción"><textarea rows="3" value={form.description} onChange={e=>set("description",e.target.value)} /></Field>
    <Field label="Fotografía (opcional)"><input type="file" accept="image/png,image/jpeg,image/webp" onChange={e=>setFile(e.target.files?.[0] || null)} /><small>JPG, PNG o WEBP. Máximo 5 MB.</small></Field>
    <div className="modal-actions"><button type="button" className="btn secondary" onClick={onClose}>Cancelar</button><button disabled={busy} className="btn primary">{busy ? "Guardando..." : "Guardar producto"}</button></div>
  </form>;
}

function CategoryForm({ initial, onSave, onClose, onNotify }) {
  const [name,setName]=useState(initial?.name || "");
  const [description,setDescription]=useState(initial?.description || "");
  const [busy,setBusy]=useState(false);
  async function submit(e){e.preventDefault();setBusy(true);try{await onSave({name,description});}catch(e){onNotify(errText(e), "error");}finally{setBusy(false);}}
  return <form onSubmit={submit} className="form-grid">
    <Field label="Nombre *"><input required maxLength="100" value={name} onChange={e=>setName(e.target.value)} /></Field>
    <Field label="Descripción"><textarea rows="3" value={description} onChange={e=>setDescription(e.target.value)} /></Field>
    <div className="modal-actions"><button type="button" className="btn secondary" onClick={onClose}>Cancelar</button><button disabled={busy} className="btn primary">{busy?"Guardando...":"Guardar categoría"}</button></div>
  </form>;
}

function ProductRows({ rows, onEdit, onDeactivate, onReactivate, inactive = false }) {
  if (!rows.length) return <div className="empty">No hay productos para mostrar.</div>;
  return <div className="table-wrap"><table><thead><tr><th>Producto</th><th>SKU</th><th>Categoría</th><th>Precio</th><th>Stock</th><th>Stock mínimo</th><th>Estado</th><th>Acciones</th></tr></thead>
    <tbody>{rows.map(p=><tr key={p.id}><td><div className="product-cell">{imageUrl(p) ? <img src={imageUrl(p)} alt="" /> : <div className="placeholder">IMG</div>}<strong>{p.name}</strong></div></td>
      <td>{p.sku}</td><td>{p.category_name || p.category || "—"}</td><td>{money(p.price)}</td><td>{p.stock_quantity}</td><td>{p.minimum_stock}</td>
      <td><span className={`status ${p.is_active ? "active":"inactive"}`}>{p.is_active ? "Activo":"Inactivo"}</span></td>
      <td className="actions">{inactive ? <button className="text-btn" onClick={()=>onReactivate(p)}>Reactivar</button> : <><button className="text-btn" onClick={()=>onEdit(p)}>Editar</button><button className="text-btn danger" onClick={()=>onDeactivate(p)}>Desactivar</button></>}</td>
    </tr>)}</tbody></table></div>;
}

function MovementSection({ onNotify, onMovementSaved }) {
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const [type, setType] = useState("ENTRY");
  const [productId, setProductId] = useState("");
  const [quantity, setQuantity] = useState("");
  const [reason, setReason] = useState("COMPRA");
  const [description, setDescription] = useState("");

  const [filterProduct, setFilterProduct] = useState("");
  const [filterType, setFilterType] = useState("");

  const reasons = {
    ENTRY: [
      ["COMPRA", "Compra"],
      ["DEVOLUCION", "Devolución"],
      ["AJUSTE", "Ajuste"],
      ["OTRO", "Otro"]
    ],
    EXIT: [
      ["VENTA", "Venta"],
      ["DANADO", "Dañado"],
      ["VENCIDO", "Vencido"],
      ["AJUSTE", "Ajuste"],
      ["OTRO", "Otro"]
    ]
  };

  const loadProducts = useCallback(async () => {
    try {
      const result = await api.products("", "");
      setProducts(Array.isArray(result) ? result.filter(p => p.is_active) : []);
    } catch (e) {
      onNotify(errText(e), "error");
    }
  }, [onNotify]);

  const loadMovements = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const result = await api.movements({
        product_id: filterProduct,
        movement_type: filterType,
        limit: 100,
        offset: 0
      });

      setMovements(Array.isArray(result) ? result : []);
    } catch (e) {
      setError(errText(e));
    } finally {
      setLoading(false);
    }
  }, [filterProduct, filterType]);

  useEffect(() => {
    loadProducts();
  }, [loadProducts]);

  useEffect(() => {
    loadMovements();
  }, [loadMovements]);

  async function submit(e) {
    e.preventDefault();

    if (!productId) {
      onNotify("Selecciona un producto.", "error");
      return;
    }

    const amount = Number(quantity);

    if (!Number.isSafeInteger(amount) || amount <= 0) {
      onNotify("La cantidad debe ser un entero positivo.", "error");
      return;
    }

    setSaving(true);

    try {
      await api.createMovement({
        product_id: Number(productId),
        movement_type: type,
        quantity: amount,
        reason,
        description: description.trim() || null
      });

      setQuantity("");
      setDescription("");

      await loadMovements();
      await loadProducts();
      await onMovementSaved();

      onNotify(
        type === "ENTRY"
          ? "Entrada registrada correctamente."
          : "Salida registrada correctamente."
      );
    } catch (e) {
      onNotify(errText(e), "error");
    } finally {
      setSaving(false);
    }
  }

  const entries = movements
    .filter(m => m.movement_type === "ENTRY")
    .reduce((sum, m) => sum + Number(m.quantity), 0);

  const exits = movements
    .filter(m => m.movement_type === "EXIT")
    .reduce((sum, m) => sum + Number(m.quantity), 0);

  const formatDate = (value) =>
    new Date(value).toLocaleString("es-PE", {
      dateStyle: "short",
      timeStyle: "short"
    });

  return (
    <section className="movement-section">
      <div className="stats-grid movement-stats">
        <Stat label="Entradas consultadas" value={entries} />
        <Stat label="Salidas consultadas" value={exits} />
        <Stat label="Movimientos consultados" value={movements.length} />
      </div>

      <div className="panel">
        <div className="panel-title">
          <div>
            <h2>Registrar movimiento</h2>
            <p>Registra las entradas y salidas de productos.</p>
          </div>
        </div>

        <form className="form-grid" onSubmit={submit}>
          <Field label="Tipo de movimiento *">
            <select
              value={type}
              onChange={e => {
                const nextType = e.target.value;
                setType(nextType);
                setReason(reasons[nextType][0][0]);
              }}
            >
              <option value="ENTRY">Entrada</option>
              <option value="EXIT">Salida</option>
            </select>
          </Field>

          <Field label="Producto *">
            <select
              required
              value={productId}
              onChange={e => setProductId(e.target.value)}
            >
              <option value="">Selecciona un producto</option>
              {products.map(p => (
                <option key={p.id} value={p.id}>
                  {p.sku} - {p.name} (Stock: {p.stock_quantity})
                </option>
              ))}
            </select>
          </Field>

          <Field label="Cantidad *">
            <input
              required
              type="number"
              min="1"
              step="1"
              value={quantity}
              onChange={e => setQuantity(e.target.value)}
              placeholder="Ej. 10"
            />
          </Field>

          <Field label="Motivo *">
            <select
              required
              value={reason}
              onChange={e => setReason(e.target.value)}
            >
              {reasons[type].map(([value, label]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </select>
          </Field>

          <Field label="Descripción adicional (opcional)">
            <textarea
              rows="3"
              maxLength="1000"
              value={description}
              onChange={e => setDescription(e.target.value)}
              placeholder="Agrega detalles del movimiento..."
            />
          </Field>

          <div className="modal-actions">
            <button
              className="btn primary"
              disabled={saving || products.length === 0}
            >
              {saving ? "Registrando..." : "Registrar movimiento"}
            </button>
          </div>
        </form>
      </div>

      <div className="panel">
        <div className="panel-title">
          <div>
            <h2>Historial de movimientos</h2>
            <p>Consulta las entradas y salidas registradas.</p>
          </div>
          <button
            className="btn secondary"
            onClick={loadMovements}
            disabled={loading}
          >
            Actualizar
          </button>
        </div>

        <div className="filters">
          <select
            value={filterProduct}
            onChange={e => setFilterProduct(e.target.value)}
          >
            <option value="">Todos los productos</option>
            {products.map(p => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
          </select>

          <select
            value={filterType}
            onChange={e => setFilterType(e.target.value)}
          >
            <option value="">Todos los movimientos</option>
            <option value="ENTRY">Entradas</option>
            <option value="EXIT">Salidas</option>
          </select>
        </div>

        {error && <div className="error-banner">{error}</div>}

        {loading ? (
          <div className="loading">Cargando movimientos...</div>
        ) : movements.length === 0 ? (
          <div className="empty">No hay movimientos para mostrar.</div>
        ) : (
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Fecha</th>
                  <th>Producto</th>
                  <th>Tipo</th>
                  <th>Cantidad</th>
                  <th>Motivo</th>
                  <th>Stock anterior</th>
                  <th>Stock posterior</th>
                </tr>
              </thead>
              <tbody>
                {movements.map(m => (
                  <tr key={m.id}>
                    <td>{formatDate(m.created_at)}</td>
                    <td>
                      <strong>{m.product_name}</strong>
                      <br />
                      <small>{m.sku}</small>
                    </td>
                    <td>
                      <span className={`movement-badge ${m.movement_type.toLowerCase()}`}>
                        {m.movement_type === "ENTRY" ? "Entrada" : "Salida"}
                      </span>
                    </td>
                    <td>
                      <strong>
                        {m.movement_type === "ENTRY" ? "+" : "-"}
                        {m.quantity}
                      </strong>
                    </td>
                    <td>{m.reason}</td>
                    <td>{m.stock_before}</td>
                    <td>{m.stock_after}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <p className="movement-note">
          Se muestran hasta 100 movimientos por consulta. El historial
          original se conserva en el servidor.
        </p>
      </div>
    </section>
  );
}

export default function App() {
  const [page,setPage]=useState("Dashboard");
  const [summary,setSummary]=useState({});
  const [recentProducts,setRecentProducts]=useState([]);
  const [products,setProducts]=useState([]);
  const [inactiveProducts,setInactiveProducts]=useState([]);
  const [categories,setCategories]=useState([]);
  const [allCategories,setAllCategories]=useState([]);
  const [inventory,setInventory]=useState([]);
  const [search,setSearch]=useState("");
  const [categoryFilter,setCategoryFilter]=useState("");
  const [modal,setModal]=useState(null);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [toast,setToast]=useState(null);
  const [appVersion, setAppVersion] = useState({
    version: "1.0.0",
    environment: "blue"
  });
  const toastTimer=useRef(null);
  const confirmResolver=useRef(null);
  const [confirmDialog,setConfirmDialog]=useState(null);

  const notify = useCallback((message, type="success") => {
    setToast({message, type});
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 5000);
  }, []);
  const askConfirm = (title, message, confirmLabel="Confirmar") => new Promise(resolve => {
    confirmResolver.current = resolve;
    setConfirmDialog({title,message,confirmLabel});
  });
  const finishConfirm = (value) => {
    setConfirmDialog(null);
    if (confirmResolver.current) confirmResolver.current(value);
    confirmResolver.current = null;
  };

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const [s,p,ip,c,ac,i,r] = await Promise.all([
        api.summary(), api.products(search,categoryFilter), api.inactiveProducts(),
        api.categories(false), api.categories(true), api.inventory(), api.recentProducts()
      ]);
      setSummary(s || {}); setProducts(p || []); setInactiveProducts(ip || []);
      setCategories(c || []); setAllCategories(ac || []); setInventory(i || []);
      setRecentProducts(Array.isArray(r) ? r : (r?.products || []));
    } catch(e) { setError(errText(e)); }
    finally { setLoading(false); }
  },[search,categoryFilter]);

  useEffect(()=>{load();},[load]);
  useEffect(() => {
  let active = true;

  const fetchVersion = async () => {
    try {
      const response = await fetch("/version", { cache: "no-store" });
      if (!response.ok) throw new Error("No se pudo consultar la versión");

      const data = await response.json();

      if (active) {
        setAppVersion({
          version: data.version,
          environment: data.environment
        });
      }
    } catch (error) {
      console.error("Error consultando versión:", error);
    }
  };

  fetchVersion();
  const interval = setInterval(fetchVersion, 15000);

  return () => {
    active = false;
    clearInterval(interval);
  };
}, []);

  async function saveProduct(data,file) {
    const editing = modal?.type === "editProduct";
    const result = editing ? await api.updateProduct(modal.item.id,data) : await api.createProduct(data);
    const id = editing ? modal.item.id : result.id;

    if (file) {
      try {
        await api.uploadProductImage(id,file);
      } catch (e) {
        setModal(null);
        await load();
        notify(
          editing
            ? `Los datos del producto se actualizaron, pero la fotografía no se pudo subir: ${errText(e)}`
            : `El producto se registró correctamente, pero la fotografía no se pudo subir: ${errText(e)}`,
          "error"
        );
        return;
      }
    }
    setModal(null);
    await load();
    notify(editing ? "Producto actualizado correctamente." : "Producto creado correctamente.");
  }
  async function editProduct(p) {
    try { const detail=await api.product(p.id); setModal({type:"editProduct",item:detail}); }
    catch(e){notify(errText(e), "error");}
  }
  async function deactivateProduct(p) {
    const accepted = await askConfirm("Desactivar producto", `¿Deseas desactivar "${p.name}"?`, "Desactivar");
    if(!accepted) return;
    try {await api.deactivateProduct(p.id);await load();notify("Producto desactivado correctamente.");}catch(e){notify(errText(e), "error");}
  }
  async function reactivateProduct(p) {
    try {await api.reactivateProduct(p.id);await load();notify("Producto reactivado correctamente.");}catch(e){notify(errText(e), "error");}
  }
  async function saveCategory(data) {
    if(modal.type==="editCategory") await api.updateCategory(modal.item.id,data);
    else await api.createCategory(data);
    setModal(null);await load();notify(modal.type==="editCategory" ? "Categoría actualizada correctamente." : "Categoría creada correctamente.");
  }
  async function deactivateCategory(c) {
    const accepted = await askConfirm("Desactivar categoría", `¿Deseas desactivar "${c.name}"? No se podrá desactivar si tiene productos activos asociados.`, "Desactivar");
    if(!accepted) return;
    try{await api.deactivateCategory(c.id);await load();notify("Categoría desactivada correctamente.");}catch(e){notify(errText(e), "error");}
  }
  async function reactivateCategory(c) {
    try{await api.reactivateCategory(c.id);await load();notify("Categoría reactivada correctamente.");}catch(e){notify(errText(e), "error");}
  }
  async function removeImage(p) {
    const accepted = await askConfirm("Eliminar fotografía", "¿Deseas eliminar la fotografía de este producto?", "Eliminar");
    if(!accepted) return;
    try{await api.deleteProductImage(p.id);await load();notify("Fotografía eliminada correctamente.");}catch(e){notify(errText(e), "error");}
  }

const nav=["Dashboard","Productos","Categorías","Existencias","Movimientos","Inactivos"];  const low=Number(summary.low_stock || 0), out=Number(summary.out_of_stock || 0);
  const recent=recentProducts;

  return <div className="app-shell">
    <aside className="sidebar"><div className="brand"><div className="brand-mark">IP</div><div><b>INVENTORY PRO</b><small>Gestión de inventario</small></div></div>
      <div className="nav-label">MENÚ PRINCIPAL</div>{nav.map(n=><button key={n} className={`nav-item ${page===n?"selected":""}`} onClick={()=>setPage(n)}>{n==="Dashboard"?"▦":n==="Productos"?"▣":n==="Categorías"?"▤":n==="Existencias"?"▥":n==="Movimientos"?"↔":"◷"}<span>{n}</span></button>)}
      <div className="sidebar-foot">
  Versión {appVersion.version} · {appVersion.environment.toUpperCase()}
</div>
    </aside>
    <main className="main">
      <header className="topbar"><div><span className="eyebrow">INVENTORY PRO</span><h1>{page}</h1></div><button className="btn secondary" onClick={load}>↻ Actualizar</button></header>
      {error && <div className="error-banner">{error}</div>}
      {loading && <div className="loading">Cargando información...</div>}
      {!loading && page==="Dashboard" && <section>
        <div className="stats-grid">
          <Stat label="Productos activos" value={summary.total_products ?? 0}/>
          <Stat label="Categorías" value={summary.total_categories ?? 0}/>
          <Stat label="Unidades en inventario" value={summary.total_units ?? 0}/>
          <Stat label="Valor del inventario" value={money(summary.inventory_value)}/>
          <Stat label="Stock bajo" value={low}/>
          <Stat label="Sin existencias" value={out}/>
        </div>
        <div className="panel"><div className="panel-title"><div><h2>Productos recientes</h2><p>Últimos productos registrados</p></div><button className="text-btn" onClick={()=>setPage("Productos")}>Ver productos</button></div>
          <ProductRows rows={recent} onEdit={editProduct} onDeactivate={deactivateProduct}/></div>
      </section>}
      {!loading && page==="Productos" && <section className="panel">
        <div className="panel-title"><div><h2>Productos</h2><p>Administra la información de tus productos</p></div><button className="btn primary" onClick={()=>setModal({type:"newProduct"})}>+ Nuevo producto</button></div>
        <div className="filters"><input placeholder="Buscar por nombre o SKU..." value={search} onChange={e=>setSearch(e.target.value)} /><select value={categoryFilter} onChange={e=>setCategoryFilter(e.target.value)}><option value="">Todas las categorías</option>{categories.map(c=><option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
        <ProductRows rows={products} onEdit={editProduct} onDeactivate={deactivateProduct}/>
      </section>}
      {!loading && page==="Categorías" && <section className="panel">
        <div className="panel-title"><div><h2>Categorías activas</h2><p>Crea, modifica y administra categorías</p></div><button className="btn primary" onClick={()=>setModal({type:"newCategory"})}>+ Nueva categoría</button></div>
        <CategoryRows rows={categories} onEdit={c=>setModal({type:"editCategory",item:c})} onDeactivate={deactivateCategory}/>
        <div className="subsection"><h2>Categorías inactivas</h2><CategoryRows rows={allCategories.filter(c=>!c.is_active)} inactive onReactivate={reactivateCategory}/></div>
      </section>}
      {!loading && page==="Existencias" && <section className="panel"><div className="panel-title"><div><h2>Existencias</h2><p>Consulta de solo lectura del stock actual</p></div></div><ProductRows rows={inventory} onEdit={editProduct} onDeactivate={deactivateProduct}/></section>}
      {!loading && page==="Inactivos" && <section className="panel"><div className="panel-title"><div><h2>Productos inactivos</h2><p>Reactiva productos cuando corresponda</p></div></div><ProductRows rows={inactiveProducts} inactive onReactivate={reactivateProduct}/></section>}
    {!loading && page==="Movimientos" && (
  <MovementSection
    onNotify={notify}
    onMovementSaved={load}
  />
)}
    </main>
    {modal && <Modal title={modal.type==="newProduct"?"Nuevo producto":modal.type==="editProduct"?"Editar producto":modal.type==="newCategory"?"Nueva categoría":"Editar categoría"} onClose={()=>setModal(null)}>
      {(modal.type==="newProduct"||modal.type==="editProduct") && <>
        {modal.type==="editProduct" && modal.item?.image_path && <div className="current-image"><img src={modal.item.image_path} alt="Fotografía actual"/><button className="text-btn danger" onClick={()=>removeImage(modal.item)}>Eliminar fotografía actual</button></div>}
        <ProductForm initial={modal.type==="editProduct"?modal.item:null} categories={categories} onSave={saveProduct} onClose={()=>setModal(null)} onNotify={notify}/>
      </>}
      {(modal.type==="newCategory"||modal.type==="editCategory") && <CategoryForm initial={modal.item} onSave={saveCategory} onClose={()=>setModal(null)} onNotify={notify}/>}
    </Modal>}
    {toast && <div className={`toast ${toast.type}`} role="status"><span className="toast-symbol">{toast.type==="error"?"!":"✓"}</span><span>{toast.message}</span><button onClick={()=>setToast(null)}>×</button></div>}
    {confirmDialog && <div className="modal-backdrop"><section className="confirm-modal"><div className="confirm-icon">!</div><h2>{confirmDialog.title}</h2><p>{confirmDialog.message}</p><div className="modal-actions"><button className="btn secondary" onClick={()=>finishConfirm(false)}>Cancelar</button><button className="btn primary" onClick={()=>finishConfirm(true)}>{confirmDialog.confirmLabel}</button></div></section></div>}
  </div>;
}

function Stat({label,value}) {return <div className="stat-card"><span>{label}</span><strong>{value}</strong></div>;}

function CategoryRows({rows,onEdit,onDeactivate,onReactivate,inactive=false}) {
  if(!rows.length)return <div className="empty">No hay categorías para mostrar.</div>;
  return <div className="category-list">{rows.map(c=><div className="category-row" key={c.id}><div><strong>{c.name}</strong><p>{c.description || "Sin descripción"} · {c.active_products ?? 0} productos activos</p></div><div className="actions">{inactive?<button className="text-btn" onClick={()=>onReactivate(c)}>Reactivar</button>:<><button className="text-btn" onClick={()=>onEdit(c)}>Editar</button><button className="text-btn danger" onClick={()=>onDeactivate(c)}>Desactivar</button></>}</div></div>)}</div>;
}
