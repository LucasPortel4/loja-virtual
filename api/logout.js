const { json } = require("./_lib");
module.exports = (req, res) => {
  if (req.method !== "POST") return json(res, 405, { error: "Método não permitido" });
  res.setHeader("Set-Cookie", "afterheaven_admin=; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=0");
  return json(res, 200, { authenticated: false });
};
