// ====== Mencari teknisi ======
// Mode demo: pencarian belum terhubung ke layanan teknisi. Setelah bilah
// progres penuh, halaman lanjut ke ruang chat.
(function () {
  if (!window.KD.requireUser()) return;

  var LABEL = { hape: "Hape", laptop: "Laptop", komputer: "Komputer" };
  var current;
  try {
    current = window.KD.current();
  } catch (error) {
    document.getElementById("searchName").textContent = error.message;
    return;
  }
  if (!current || !current.deviceId) {
    window.location.replace("pilih-perangkat.html");
    return;
  }

  document.getElementById("searchKind").textContent = LABEL[current.perangkat] || "Perangkat";
  document.getElementById("searchName").textContent = current.deviceLabel;
  document.getElementById("backLink").href = "pilih-model.html?perangkat=" +
    encodeURIComponent(current.perangkat) + "&jenis=" + encodeURIComponent(current.jenis || "optimasi");

  var value = document.getElementById("searchValue");
  var reduced = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  window.setTimeout(function () { value.classList.add("is-filling"); }, 200);
  window.setTimeout(function () {
    window.location.href = "chat-teknisi.html";
  }, reduced ? 1500 : 3000);
})();
