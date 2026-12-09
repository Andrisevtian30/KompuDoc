(function () {
  if (!window.KD.requireUser()) return;
  var content = document.getElementById("historyContent");
  window.KD.api("/riwayat").then(function (response) {
    if (!response.items.length) {
      content.replaceChildren(
        window.KD.element("div", "kd-empty-state", ""),
        window.KD.element("h2", "", "Belum ada riwayat"),
        window.KD.element("p", "kd-muted-copy", "Konsultasi yang kamu mulai akan muncul di sini.")
      );
      return;
    }
    var list = window.KD.element("div", "kd-history-list");
    response.items.forEach(function (item) {
      var card = window.KD.element("article", "kd-history-card");
      var title = item.type === "konsultasi"
        ? (item.answers.gejala || item.answers.masalah || item.deviceLabel)
        : "Troubleshooting: " + item.query;
      var status = item.status === "open" ? "Menunggu teknisi" : item.status || "Selesai";
      card.append(
        window.KD.element("span", "kd-history-icon", item.type === "konsultasi" ? "⌁" : "?"),
        window.KD.element("div", "kd-history-copy", ""),
        window.KD.element("span", "kd-status-tag", status)
      );
      var copy = card.children[1];
      copy.append(
        window.KD.element("strong", "", title),
        window.KD.element("small", "", (item.deviceLabel || item.device || "Bantuan") + " · " +
          new Date(item.createdAt).toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" }))
      );
      list.append(card);
    });
    content.replaceChildren(window.KD.element("h1", "kd-section-heading", "Aktivitas terbaru"), list);
  }).catch(function (error) {
    content.replaceChildren(window.KD.element("p", "kd-error-copy", error.message));
  });
})();
