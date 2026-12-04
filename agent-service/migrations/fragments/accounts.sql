-- Reuse existing public.users. Passwords and account IDs stay in the main database.
CREATE TABLE IF NOT EXISTS business_sessions (
    token_hash VARCHAR(64) PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    expires_at TIMESTAMP WITH TIME ZONE NOT NULL
);
CREATE INDEX IF NOT EXISTS ix_business_sessions_user_id ON business_sessions(user_id);
CREATE INDEX IF NOT EXISTS ix_business_sessions_expires_at ON business_sessions(expires_at);

CREATE TABLE IF NOT EXISTS family_members (
    id BIGSERIAL PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES users(id),
    name VARCHAR(40) NOT NULL,
    relation VARCHAR(20) NOT NULL,
    birth_date DATE NOT NULL,
    gender VARCHAR(10) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_family_members_relation CHECK (relation IN ('self', 'spouse', 'child', 'parent', 'other')),
    CONSTRAINT chk_family_members_gender CHECK (gender IN ('male', 'female'))
);
CREATE INDEX IF NOT EXISTS ix_family_members_user_id ON family_members(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS uq_family_members_self ON family_members(user_id) WHERE relation = 'self';

CREATE TABLE IF NOT EXISTS product_favorites (
    user_id BIGINT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    product_id BIGINT NOT NULL REFERENCES products(id),
    PRIMARY KEY (user_id, product_id)
);
