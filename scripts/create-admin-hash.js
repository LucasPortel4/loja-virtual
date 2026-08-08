const bcrypt = require("bcryptjs");
const readline = require("readline");

if (!process.stdin.isTTY) {
  console.error("Execute este comando diretamente no terminal.");
  process.exit(1);
}

process.stdout.write("Senha do painel (não será exibida): ");
process.stdin.setRawMode(true);
process.stdin.resume();
process.stdin.setEncoding("utf8");

let password = "";
process.stdin.on("data", (key) => {
  if (key === "\r" || key === "\n") {
    process.stdin.setRawMode(false);
    process.stdin.pause();
    console.log("\n\nCopie este valor para ADMIN_PASSWORD_HASH na Vercel:");
    console.log(bcrypt.hashSync(password, 12));
    return;
  }
  if (key === "\u0003") process.exit(0);
  if (key === "\u007f" || key === "\b") { password = password.slice(0, -1); return; }
  password += key;
});
