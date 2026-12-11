// Alamat backend. Di komputer sendiri memakai localhost; di produksi ganti PRODUCTION_API
// dengan URL layanan backend (mis. https://kompudoc-production.up.railway.app) lalu commit.
(function () {
  var PRODUCTION_API = "https://kompudoc-production.up.railway.app";
  var host = window.location.hostname;
  var local = host === "localhost" || host === "127.0.0.1" || host === "" || host === "[::1]";
  var apiBase = local ? "http://localhost:3000" : PRODUCTION_API;
  window.KD_CONFIG = {
    apiBase: apiBase,
    wsBase: apiBase.replace(/^http/, "ws")
  };
})();
