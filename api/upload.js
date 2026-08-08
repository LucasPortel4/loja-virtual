const { put } = require("@vercel/blob");
const { json, requireAdmin } = require("./_lib");
module.exports = async (req, res) => {
  if (req.method !== "POST") return json(res, 405, { error: "Método não permitido" });
  if (!requireAdmin(req, res)) return;
  const type = req.headers["content-type"] || "";
  const size = Number(req.headers["content-length"] || 0);
  if (!type.startsWith("image/") || size > 5 * 1024 * 1024) return json(res, 400, { error: "Envie uma imagem de até 5 MB" });
  try {
    const name = String(req.headers["x-file-name"] || "produto.jpg").replace(/[^a-zA-Z0-9._-]/g, "_");
    const blob = await put(`products/${Date.now()}-${name}`, req, { access: "public", contentType: type, addRandomSuffix: true });
    return json(res, 201, { url: blob.url });
  } catch { return json(res, 500, { error: "Falha no upload" }); }
};
module.exports.config = { api: { bodyParser: false } };
