-- 增量补充方案与自助订单关联；不覆盖既有业务记录。
ALTER TABLE insurance_plans ADD COLUMN IF NOT EXISTS request_hash VARCHAR(64);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS plan_item_id UUID REFERENCES insurance_plan_items(id);
CREATE UNIQUE INDEX IF NOT EXISTS ux_orders_active_plan_item ON orders(plan_item_id)
    WHERE plan_item_id IS NOT NULL AND is_demo AND status <> 'cancelled';
ALTER TABLE insurance_plan_items DROP CONSTRAINT IF EXISTS chk_insurance_plan_items_status;
ALTER TABLE insurance_plan_items ADD CONSTRAINT chk_insurance_plan_items_status
    CHECK (status IN ('uninsured', 'applying', 'insured'));
