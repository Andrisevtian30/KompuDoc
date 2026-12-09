const app = require("./app");

const { port } = require("./config");
app.listen(port, () => console.log(`KompuDoc backend berjalan di http://localhost:${port}`));
