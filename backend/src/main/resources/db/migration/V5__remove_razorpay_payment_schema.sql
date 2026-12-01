-- Razorpay was removed from the product scope. Keep V4 intact for Flyway
-- checksum/history compatibility, then remove its unused gateway-specific schema.
DROP TABLE IF EXISTS processed_payment_webhooks;

DROP INDEX IF EXISTS uq_payments_gateway_order_id;
DROP INDEX IF EXISTS uq_payments_gateway_payment_id;

ALTER TABLE payments
    DROP COLUMN IF EXISTS gateway_order_id,
    DROP COLUMN IF EXISTS gateway_payment_id,
    DROP COLUMN IF EXISTS gateway_signature;
