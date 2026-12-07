-- Migration 002: Stage 3 Operations (Order discount/VAT, Payment refunds, Stock movement audit)
-- Idempotent: safe to run multiple times, no DROP statements.

IF COL_LENGTH('orders', 'subtotal_amount') IS NULL
BEGIN
    ALTER TABLE orders ADD subtotal_amount DECIMAL(18,2) NULL;
END;
GO

IF COL_LENGTH('orders', 'discount_type') IS NULL
BEGIN
    ALTER TABLE orders ADD discount_type VARCHAR(10) NULL;
END;
GO

IF COL_LENGTH('orders', 'discount_value') IS NULL
BEGIN
    ALTER TABLE orders ADD discount_value DECIMAL(18,2) NOT NULL
        CONSTRAINT DF_orders_discount_value DEFAULT 0;
END;
GO

IF COL_LENGTH('orders', 'discount_amount') IS NULL
BEGIN
    ALTER TABLE orders ADD discount_amount DECIMAL(18,2) NOT NULL
        CONSTRAINT DF_orders_discount_amount DEFAULT 0;
END;
GO

IF COL_LENGTH('orders', 'vat_rate') IS NULL
BEGIN
    ALTER TABLE orders ADD vat_rate DECIMAL(5,2) NOT NULL
        CONSTRAINT DF_orders_vat_rate DEFAULT 0;
END;
GO

IF COL_LENGTH('orders', 'vat_amount') IS NULL
BEGIN
    ALTER TABLE orders ADD vat_amount DECIMAL(18,2) NOT NULL
        CONSTRAINT DF_orders_vat_amount DEFAULT 0;
END;
GO

IF COL_LENGTH('orders', 'grand_total') IS NULL
BEGIN
    ALTER TABLE orders ADD grand_total DECIMAL(18,2) NULL;
END;
GO

IF NOT EXISTS (SELECT 1 FROM site_settings WHERE setting_key = 'vat_rate')
BEGIN
    INSERT INTO site_settings (setting_key, setting_value, updated_at)
    VALUES ('vat_rate', N'8', SYSDATETIME());
END;
GO

IF OBJECT_ID('payment_refunds', 'U') IS NULL
BEGIN
    CREATE TABLE payment_refunds (
        id           INT IDENTITY(1,1) PRIMARY KEY,
        payment_id   INT NOT NULL REFERENCES payments(id),
        order_id     INT NOT NULL REFERENCES orders(id),
        amount       DECIMAL(18,2) NOT NULL CHECK (amount > 0),
        reason       NVARCHAR(500) NOT NULL,
        refunded_by  INT NULL REFERENCES users(id),
        created_at   DATETIME2 NOT NULL DEFAULT SYSDATETIME()
    );
END;
GO

IF COL_LENGTH('stock_movements', 'order_item_id') IS NULL
BEGIN
    ALTER TABLE stock_movements ADD order_item_id INT NULL REFERENCES order_items(id);
END;
GO

IF COL_LENGTH('stock_movements', 'note') IS NULL
BEGIN
    ALTER TABLE stock_movements ADD note NVARCHAR(300) NULL;
END;
GO
