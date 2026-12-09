(function () {
  if (!window.KD.requireUser()) return;
  var device = document.getElementById("helpDevice");
  var results = document.getElementById("helpResults");
  window.KD.api("/konsultasi/devices").then(function (items) {
    items.forEach(function (item) {
      var option = document.createElement("option");
      option.value = item.key;
      option.textContent = item.label;
      device.append(option);
    });
  }).catch(function (error) {
    results.replaceChildren(window.KD.element("p", "kd-error-copy", error.message));
  });

  document.getElementById("helpForm").addEventListener("submit", function (event) {
    event.preventDefault();
    var query = document.getElementById("helpQuery").value.trim();
    if (!query) return;
    results.replaceChildren(window.KD.element("p", "kd-muted-copy", "Mencari solusi..."));
    var params = new URLSearchParams({ q: query });
    if (device.value) params.set("device", device.value);
    window.KD.api("/troubleshooting?" + params.toString()).then(function (response) {
      if (!response.results.length) {
        results.replaceChildren(window.KD.element("p", "kd-muted-copy", "Belum ada solusi yang cocok. Coba kata kunci lain atau mulai konsultasi."));
        return;
      }
      var cards = response.results.map(function (item) {
        var card = window.KD.element("article", "kd-result-card");
        card.append(window.KD.element("h2", "", item.title), window.KD.element("p", "", item.solution));
        var link = window.KD.element("a", "kd-text-link", "Buka sumber");
        link.href = item.url;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        card.append(link);
        return card;
      });
      results.replaceChildren.apply(results, cards);
    }).catch(function (error) {
      results.replaceChildren(window.KD.element("p", "kd-error-copy", error.message));
    });
  });
})();
