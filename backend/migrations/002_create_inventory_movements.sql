CREATE TABLE inventory_movements (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,

    product_id BIGINT NOT NULL
        REFERENCES products(id)
        ON UPDATE RESTRICT
        ON DELETE RESTRICT,

    movement_type VARCHAR(10) NOT NULL,

    quantity INTEGER NOT NULL,

    reason VARCHAR(50) NOT NULL,

    description TEXT,

    stock_before INTEGER NOT NULL,

    stock_after INTEGER NOT NULL,

    is_initial_balance BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT chk_movement_type
        CHECK (movement_type IN ('ENTRY', 'EXIT')),

    CONSTRAINT chk_movement_quantity
        CHECK (quantity > 0),

    CONSTRAINT chk_movement_stock_before
        CHECK (stock_before >= 0),

    CONSTRAINT chk_movement_stock_after
        CHECK (stock_after >= 0),

    CONSTRAINT chk_movement_reason
        CHECK (
            (movement_type = 'ENTRY'
                AND reason IN ('COMPRA', 'DEVOLUCION', 'AJUSTE', 'OTRO'))
            OR
            (movement_type = 'EXIT'
                AND reason IN ('VENTA', 'DANADO', 'VENCIDO', 'AJUSTE', 'OTRO'))
        ),

    CONSTRAINT chk_movement_stock_calculation
        CHECK (
            (movement_type = 'ENTRY'
                AND stock_after::BIGINT = stock_before::BIGINT + quantity)
            OR
            (movement_type = 'EXIT'
                AND stock_after::BIGINT = stock_before::BIGINT - quantity)
        ),

    CONSTRAINT chk_initial_balance
        CHECK (
            NOT is_initial_balance
            OR (
                movement_type = 'ENTRY'
                AND reason = 'AJUSTE'
                AND stock_before = 0
                AND stock_after = quantity
            )
        )
);

-- Un único saldo inicial por producto.
CREATE UNIQUE INDEX uq_movement_initial_balance
    ON inventory_movements(product_id)
    WHERE is_initial_balance = TRUE;

-- Índices para consultas del historial.
CREATE INDEX idx_movements_product_id
    ON inventory_movements(product_id);

CREATE INDEX idx_movements_created_at
    ON inventory_movements(created_at DESC);

CREATE INDEX idx_movements_type
    ON inventory_movements(movement_type);

-- Protección del historial: no permitir modificaciones ni eliminaciones.
CREATE OR REPLACE FUNCTION prevent_inventory_movement_changes()
RETURNS TRIGGER AS $$
BEGIN
    RAISE EXCEPTION 'El historial de movimientos no puede modificarse ni eliminarse.';
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER trg_inventory_movements_immutable
BEFORE UPDATE OR DELETE ON inventory_movements
FOR EACH ROW
EXECUTE FUNCTION prevent_inventory_movement_changes();
