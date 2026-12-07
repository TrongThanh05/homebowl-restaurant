-- Migration 001: Stage 2 Security & Idempotency columns
-- Idempotent: safe to run multiple times, no DROP statements.

IF COL_LENGTH('users', 'must_change_password') IS NULL
BEGIN
    ALTER TABLE users
    ADD must_change_password BIT NOT NULL
        CONSTRAINT DF_users_must_change_password DEFAULT 0;
END;
GO

IF COL_LENGTH('payments', 'idempotency_key') IS NULL
BEGIN
    ALTER TABLE payments
    ADD idempotency_key NVARCHAR(100) NULL;
END;
GO

IF NOT EXISTS (
    SELECT 1
    FROM sys.indexes
    WHERE name = 'UX_payments_order_idempotency'
      AND object_id = OBJECT_ID('payments')
)
BEGIN
    CREATE UNIQUE INDEX UX_payments_order_idempotency
    ON payments(order_id, idempotency_key)
    WHERE idempotency_key IS NOT NULL;
END;
GO
