CREATE TABLE IF NOT EXISTS parent_chunks (
    id UUID PRIMARY KEY,
    product_id BIGINT NOT NULL,
    clause_name VARCHAR(300) NOT NULL,
    section_path TEXT[] NOT NULL DEFAULT '{}',
    content TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
CREATE TABLE IF NOT EXISTS rag_documents (
    product_id BIGINT PRIMARY KEY REFERENCES products(id),
    generation_id UUID NOT NULL,
    parent_ids UUID[] NOT NULL DEFAULT '{}',
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);
-- 接管已有知识库，不删除历史向量，也不需要重新生成嵌入。
INSERT INTO rag_documents(product_id, generation_id, parent_ids)
SELECT p.id, md5('legacy-rag:' || p.id::text)::uuid,
       COALESCE(array_agg(c.id) FILTER (WHERE c.id IS NOT NULL), '{}'::uuid[])
FROM products p LEFT JOIN parent_chunks c ON c.product_id = p.id
GROUP BY p.id ON CONFLICT(product_id) DO NOTHING;
