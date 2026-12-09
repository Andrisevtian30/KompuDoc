const app = require("./app");
const { bootstrapAdmin } = require("./routes/auth");
const { port } = require("./config");

bootstrapAdmin()
  .then(() => app.listen(port, () => console.log(`KompuDoc backend berjalan di http://localhost:${port}`)))
  .catch((err) => { console.error(err); process.exit(1); });
