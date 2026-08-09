-- Execute uma vez no SQL Editor do Supabase para adicionar a galeria de
-- feedbacks administrada pela loja. Não altera produtos, avaliações ou pedidos.
CREATE TABLE IF NOT EXISTS feedbacks (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title VARCHAR(120) NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  image_url VARCHAR(500) NOT NULL,
  product_id VARCHAR(20) REFERENCES products(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS feedbacks_created ON feedbacks (created_at DESC);
