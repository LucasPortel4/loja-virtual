const { json, requireAdmin } = require("./_lib");
module.exports = (req, res) => {
  if (req.method !== "GET") return json(res, 405, { error: "Método não permitido" });
  if (!requireAdmin(req, res)) return;
  return json(res, 200, { authenticated: true });
};
