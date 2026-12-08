
CREATE DATABASE inventario_db;
CREATE DATABASE inventario_test_v2;

-- BLUE: esquema original V1
\connect inventario_db
\i /blue/001_initial_schema.sql

-- GREEN: esquema V1 + movimientos V2
\connect inventario_test_v2
\i /green/001_initial_schema.sql
\i /green/002_create_inventory_movements.sql

-- Datos ficticios para BLUE
\connect inventario_db

INSERT INTO categories (name, description)
VALUES
    ('Abarrotes', 'Productos de consumo basico'),
    ('Bebidas', 'Bebidas para demostracion');

INSERT INTO products
    (category_id, sku, name, description, price, stock_quantity, minimum_stock)
SELECT
    c.id, NULL, 'Arroz 1 kg',
    'Producto ficticio para demostracion',
    4.50, 20, 5
FROM categories c
WHERE c.name = 'Abarrotes';

INSERT INTO products
    (category_id, sku, name, description, price, stock_quantity, minimum_stock)
SELECT
    c.id, NULL, 'Agua mineral 625 ml',
    'Producto ficticio para demostracion',
    2.00, 15, 5
FROM categories c
WHERE c.name = 'Bebidas';

-- Datos ficticios para GREEN
\connect inventario_test_v2

INSERT INTO categories (name, description)
VALUES
    ('Abarrotes', 'Productos de consumo basico'),
    ('Bebidas', 'Bebidas para demostracion');

INSERT INTO products
    (category_id, sku, name, description, price, stock_quantity, minimum_stock)
SELECT
    c.id, NULL, 'Arroz 1 kg',
    'Producto ficticio para demostracion',
    4.50, 20, 5
FROM categories c
WHERE c.name = 'Abarrotes';

INSERT INTO products
    (category_id, sku, name, description, price, stock_quantity, minimum_stock)
SELECT
    c.id, NULL, 'Agua mineral 625 ml',
    'Producto ficticio para demostracion',
    2.00, 15, 5
FROM categories c
WHERE c.name = 'Bebidas';

-- Registrar saldos iniciales de GREEN
INSERT INTO inventory_movements (
    product_id,
    movement_type,
    quantity,
    reason,
    description,
    stock_before,
    stock_after,
    is_initial_balance
)
SELECT
    id,
    'ENTRY',
    stock_quantity,
    'AJUSTE',
    'Saldo inicial de instalacion',
    0,
    stock_quantity,
    TRUE
FROM products
WHERE stock_quantity > 0;
