const { db, json } = require("./_lib");

function whatsappNumber() {
  const phone = String(process.env.WHATSAPP_PHONE || "").replace(/\D/g, "");
  return phone.length >= 10 && phone.length <= 15 ? phone : null;
}

function formatBRL(cents) {
  return new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" }).format(cents / 100);
}

module.exports = async (req, res) => {
  if (req.method !== "POST") return json(res, 405, { error: "Método não permitido" });

  const phone = whatsappNumber();
  if (!phone) return json(res, 503, { error: "O checkout pelo WhatsApp ainda não está configurado." });

  const { customerName, customerEmail, items } = req.body || {};
  if (typeof customerName !== "string" || !customerName.trim() || customerName.length > 120 ||
      typeof customerEmail !== "string" || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customerEmail) ||
      !Array.isArray(items) || items.length === 0 || items.length > 20) {
    return json(res, 400, { error: "Confira seu nome, e-mail e itens do pedido." });
  }

  const grouped = new Map();
  for (const item of items) {
    const productId = typeof item.productId === "string" ? item.productId : "";
    const size = typeof item.size === "string" && item.size.length <= 10 ? item.size : null;
    const qty = item.qty;
    if (!productId || productId.length > 20 || !Number.isInteger(qty) || qty < 1 || qty > 20) {
      return json(res, 400, { error: "Os itens do pedido são inválidos." });
    }
    const key = `${productId}\u0000${size || ""}`;
    const current = grouped.get(key) || { productId, size, qty: 0 };
    current.qty += qty;
    if (current.qty > 20) return json(res, 400, { error: "Quantidade máxima por item: 20." });
    grouped.set(key, current);
  }

  const orderItems = [...grouped.values()];
  const client = await db().connect();
  try {
    await client.query("BEGIN");
    const ids = [...new Set(orderItems.map((item) => item.productId))];
    const result = await client.query(
      "SELECT id, name, price_cents, stock FROM products WHERE id = ANY($1::varchar[]) FOR UPDATE",
      [ids]
    );
    if (result.rows.length !== ids.length) throw new Error("Produto não encontrado");

    const products = new Map(result.rows.map((product) => [product.id, product]));
    const sizesResult = await client.query(
      "SELECT product_id, label FROM product_sizes WHERE product_id = ANY($1::varchar[])",
      [ids]
    );
    const sizesByProduct = new Map();
    sizesResult.rows.forEach((row) => {
      const sizes = sizesByProduct.get(row.product_id) || [];
      sizes.push(row.label);
      sizesByProduct.set(row.product_id, sizes);
    });
    for (const item of orderItems) {
      const sizes = sizesByProduct.get(item.productId) || [];
      if (sizes.length > 0 && (!item.size || !sizes.includes(item.size))) throw new Error("Tamanho indisponível");
      if (sizes.length === 0) item.size = null;
    }
    const requestedByProduct = new Map();
    orderItems.forEach((item) => requestedByProduct.set(item.productId, (requestedByProduct.get(item.productId) || 0) + item.qty));
    for (const [productId, qty] of requestedByProduct) {
      const product = products.get(productId);
      if (product.stock !== null && product.stock < qty) throw new Error("Estoque insuficiente");
    }

    const total = orderItems.reduce((sum, item) => sum + products.get(item.productId).price_cents * item.qty, 0);
    const created = await client.query(
      "INSERT INTO orders (customer_email, total_cents, status) VALUES ($1, $2, $3) RETURNING id",
      [customerEmail.trim().toLowerCase(), total, "aguardando_whatsapp"]
    );
    const orderId = created.rows[0].id;
    for (const item of orderItems) {
      await client.query(
        "INSERT INTO order_items (order_id, product_id, size, qty) VALUES ($1, $2, $3, $4)",
        [orderId, item.productId, item.size, item.qty]
      );
    }
    await client.query("COMMIT");

    const lines = orderItems.map((item) => {
      const product = products.get(item.productId);
      return `- ${item.qty}x ${product.name}${item.size ? ` (tam. ${item.size})` : ""} — ${formatBRL(product.price_cents * item.qty)}`;
    });
    const message = [
      "Olá! Quero finalizar um pedido da After Heaven Clothes.",
      "",
      `Pedido #${orderId}`,
      `Cliente: ${customerName.trim()}`,
      `E-mail: ${customerEmail.trim().toLowerCase()}`,
      "",
      "Itens:",
      ...lines,
      "",
      `Total: ${formatBRL(total)}`,
      "",
      "Aguardo as instruções de pagamento e entrega."
    ].join("\n");
    return json(res, 201, { id: orderId, whatsappUrl: `https://wa.me/${phone}?text=${encodeURIComponent(message)}` });
  } catch (error) {
    await client.query("ROLLBACK");
    const known = error instanceof Error && ["Produto não encontrado", "Estoque insuficiente", "Tamanho indisponível"].includes(error.message);
    return json(res, known ? 400 : 500, { error: known ? error.message : "Não foi possível criar o pedido." });
  } finally {
    client.release();
  }
};
