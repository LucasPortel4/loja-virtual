const { db, json, requireAdmin } = require("../_lib");

module.exports = async (req, res) => {
  try {
    if (req.method === "GET") {
      const result = await db().query(
        `SELECT f.id, f.title, f.caption, f.image_url AS "imageUrl", f.product_id AS "productId",
                f.created_at AS "createdAt", p.name AS "productName"
           FROM feedbacks f LEFT JOIN products p ON p.id = f.product_id
          ORDER BY f.created_at DESC`
      );
      return json(res, 200, result.rows);
    }
    if (req.method !== "POST") return json(res, 405, { error: "Método não permitido" });
    if (!requireAdmin(req, res)) return;

    const { title = "", caption = "", imageUrl, productId = null } = req.body || {};
    if (typeof title !== "string" || typeof caption !== "string" || typeof imageUrl !== "string" ||
        !imageUrl.startsWith("https://") || imageUrl.length > 500 ||
        (productId !== null && (typeof productId !== "string" || productId.length > 20))) {
      return json(res, 400, { error: "Dados de feedback inválidos." });
    }
    const result = await db().query(
      `INSERT INTO feedbacks (title, caption, image_url, product_id)
       VALUES ($1, $2, $3, $4)
       RETURNING id, title, caption, image_url AS "imageUrl", product_id AS "productId", created_at AS "createdAt"`,
      [title.trim().slice(0, 120), caption.trim().slice(0, 2000), imageUrl, productId || null]
    );
    return json(res, 201, result.rows[0]);
  } catch {
    return json(res, 500, { error: "Não foi possível salvar o feedback." });
  }
};
