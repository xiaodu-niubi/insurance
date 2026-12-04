-- Add only traditional-business fields; preserve existing claims and their status.
ALTER TABLE claims ADD COLUMN IF NOT EXISTS incident_date DATE;
ALTER TABLE claims ADD COLUMN IF NOT EXISTS contact_phone VARCHAR(20);
ALTER TABLE claims ADD COLUMN IF NOT EXISTS is_demo BOOLEAN NOT NULL DEFAULT false;

CREATE TABLE IF NOT EXISTS business_claim_requests (
    user_id BIGINT NOT NULL REFERENCES users(id),
    idempotency_key VARCHAR(160) NOT NULL,
    request_hash VARCHAR(64) NOT NULL,
    claim_id UUID NOT NULL REFERENCES claims(id),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, idempotency_key)
);

CREATE INDEX IF NOT EXISTS idx_claims_business_user_submitted
    ON claims(user_id, submitted_at DESC) WHERE is_demo = true;
