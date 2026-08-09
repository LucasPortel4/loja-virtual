-- PostgreSQL / Supabase. Execute no SQL Editor do projeto Supabase.
CREATE TABLE products (
  id VARCHAR(20) PRIMARY KEY, name VARCHAR(120) NOT NULL,
  category VARCHAR(20) NOT NULL CHECK (category IN ('acessorios','roupas','calcados')),
  price_cents INTEGER NOT NULL CHECK (price_cents > 0),
  tagline VARCHAR(500) NOT NULL DEFAULT '', icon VARCHAR(30) NOT NULL DEFAULT 'tee',
  badge VARCHAR(20), stock INTEGER CHECK (stock IS NULL OR stock >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE product_images (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, product_id VARCHAR(20) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url VARCHAR(500) NOT NULL, position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  UNIQUE (product_id, position)
);
CREATE TABLE product_sizes (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, product_id VARCHAR(20) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  label VARCHAR(10) NOT NULL, position INTEGER NOT NULL DEFAULT 0 CHECK (position >= 0),
  UNIQUE (product_id, position)
);
CREATE TABLE reviews (
  id VARCHAR(24) PRIMARY KEY, product_id VARCHAR(20) NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  author VARCHAR(120) NOT NULL, rating SMALLINT NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX reviews_product_created ON reviews (product_id, created_at DESC);
CREATE TABLE feedbacks (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  title VARCHAR(120) NOT NULL DEFAULT '',
  caption TEXT NOT NULL DEFAULT '',
  image_url VARCHAR(500) NOT NULL,
  product_id VARCHAR(20) REFERENCES products(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX feedbacks_created ON feedbacks (created_at DESC);
CREATE TABLE orders (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, customer_email VARCHAR(160) NOT NULL,
  total_cents INTEGER NOT NULL CHECK (total_cents >= 0), status VARCHAR(20) NOT NULL DEFAULT 'pendente',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE order_items (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY, order_id BIGINT NOT NULL REFERENCES orders(id),
  product_id VARCHAR(20) NOT NULL REFERENCES products(id), size VARCHAR(10),
  qty INTEGER NOT NULL CHECK (qty > 0)
);
