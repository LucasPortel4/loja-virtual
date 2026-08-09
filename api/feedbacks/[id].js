const { db, json, requireAdmin } = require("../_lib");

module.exports = async (req, res) => {
  if (req.method !== "DELETE") return json(res, 405, { error: "Método não permitido" });
  if (!requireAdmin(req, res)) return;
  try {
    const result = await db().query("DELETE FROM feedbacks WHERE id=$1", [String(req.query.id)]);
    return result.rowCount ? json(res, 204, {}) : json(res, 404, { error: "Feedback não encontrado." });
  } catch {
    return json(res, 500, { error: "Não foi possível remover o feedback." });
  }
};
