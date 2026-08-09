-- Execute uma vez no SQL Editor do Supabase para permitir descrições maiores.
ALTER TABLE products
  ALTER COLUMN tagline TYPE VARCHAR(500);
