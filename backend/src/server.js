const app = require("./app");
const { bootstrapAdmin } = require("./routes/auth");
const { port, host } = require("./config");
const realtime = require("./realtime");

bootstrapAdmin()
  .then(() => {
    const server = app.listen(port, host, () => console.log(`KompuDoc backend berjalan di http://localhost:${port}`));
    realtime.attach(server);
  })
  .catch((err) => { console.error(err); process.exit(1); });
