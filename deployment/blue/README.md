# INVENTORY PRO — V1.0

Sistema local de gestión de inventario. Stack: React + Vite + Tailwind, Node.js + Express y PostgreSQL 16.

## Requisitos
- Docker Desktop y Docker Compose (recomendado), o Node.js 20+ y PostgreSQL 16 para ejecución manual.
- No incluye autenticación: cualquier persona con acceso a la aplicación puede operar el inventario. Está pensado para desarrollo/demostración local, no para exponerse directamente a Internet.

## Ejecutar con Docker
1. Copiar `.env.example` a `.env`.
2. Cambiar `POSTGRES_PASSWORD` por una contraseña local propia.
3. En la raíz ejecutar: `docker compose up --build`.
4. Abrir `http://localhost:5173`. API: `http://localhost:3000/api/v1/health`.

Las migraciones se ejecutan automáticamente al inicializar un volumen PostgreSQL nuevo. Si ya existe un volumen, los scripts de inicialización no se vuelven a ejecutar.

## Ejecutar sin Docker
1. Crear una base PostgreSQL llamada `inventario_db`.
2. Ejecutar `backend/migrations/001_initial_schema.sql`.
3. En `backend`, instalar: `npm install`.
4. Crear `backend/.env` usando `backend/.env.example` y configurar `DATABASE_URL`.
5. Ejecutar `npm run dev` en backend.
6. En `frontend`, ejecutar `npm install` y `npm run dev`.

## Pruebas automatizadas
Desde la raíz:
```bash
npm install
npm test
```
Backend:
```bash
npm run test --workspace backend
```
Frontend:
```bash
npm run test --workspace frontend
```
Cobertura inicial:
- Backend: endpoints de salud y validaciones de reglas de negocio aisladas.
- Frontend: renderizado del panel y navegación básica.
Las pruebas que requieren PostgreSQL real se pueden ampliar ejecutándolas contra una base de pruebas independiente; no se ejecutan contra datos de producción.

## Funcionalidad incluida
- Dashboard con indicadores y gráficos básicos.
- Alta, consulta, edición, desactivación y reactivación de productos.
- Categorías con bloqueo de desactivación cuando tienen productos activos.
- Consulta de existencias.
- SKU correlativo `PROD001`, `PROD002`... `PROD1000`... no reutilizable.
- Fotografías convertidas a WEBP y almacenadas en volumen Docker.
- Stock inicial al crear producto. La edición general no modifica el stock.
- Migración V1 preparada para incorporar movimientos en una migración posterior de V2.

## Decisiones y límites
- No hay login ni cuentas de usuario.
- No hay entradas/salidas de stock en V1.
- No se incluye borrado físico de productos ni categorías.
- La API restringe tipos y tamaños de imágenes; en producción deberá añadirse control de acceso y protección perimetral antes de exponerla a redes no confiables.
