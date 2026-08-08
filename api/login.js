const bcrypt = require("bcryptjs");
const { json, createSession } = require("./_lib");
module.exports = async (req, res) => {
  if (req.method !== "POST") return json(res, 405, { error: "Método não permitido" });
  try {
    if (!process.env.ADMIN_PASSWORD_HASH) throw new Error("ADMIN_PASSWORD_HASH não configurada");
    const valid = await bcrypt.compare(String(req.body && req.body.password || ""), process.env.ADMIN_PASSWORD_HASH);
    if (!valid) return json(res, 401, { error: "Senha incorreta" });
    res.setHeader("Set-Cookie", `afterheaven_admin=${createSession()}; Path=/; HttpOnly; SameSite=Lax; Secure; Max-Age=28800`);
    return json(res, 200, { authenticated: true });
  } catch { return json(res, 500, { error: "Não foi possível concluir o login" }); }
};
