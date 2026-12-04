-- 在现有 PostgreSQL 业务表上补充自助投保关联；保留全部既有智能体数据。
ALTER TABLE orders ADD COLUMN IF NOT EXISTS quote_id UUID REFERENCES premium_quotes(id);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS member_id BIGINT REFERENCES family_members(id);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS ux_orders_business_quote ON orders(quote_id) WHERE quote_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_orders_business_user ON orders(user_id, created_at DESC) WHERE is_demo;
CREATE INDEX IF NOT EXISTS ix_orders_member ON orders(member_id) WHERE member_id IS NOT NULL;

ALTER TABLE policies ADD COLUMN IF NOT EXISTS order_id UUID REFERENCES orders(id);
ALTER TABLE policies ADD COLUMN IF NOT EXISTS member_id BIGINT REFERENCES family_members(id);
ALTER TABLE policies ADD COLUMN IF NOT EXISTS renewal_reminder BOOLEAN NOT NULL DEFAULT TRUE;
ALTER TABLE policies ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT FALSE;
CREATE UNIQUE INDEX IF NOT EXISTS ux_policies_business_order ON policies(order_id) WHERE order_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS ix_policies_business_user ON policies(user_id, created_at DESC) WHERE is_demo;
