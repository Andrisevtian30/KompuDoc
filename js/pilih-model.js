(function () {
  var user = window.KD.requireUser();
  if (!user) return;

  var labels = { hape: "Hape", laptop: "Laptop", komputer: "Komputer" };
  var consultationLabels = {
    kerusakan: "Kerusakan",
    optimasi: "Optimasi performa",
    upgrade: "Upgrade perangkat",
    rekomendasi: "Rekomendasi beli"
  };
  var icons = {
    hape: "assets/pilih-perangkat/smartphone.svg",
    laptop: "assets/pilih-perangkat/laptop.svg",
    komputer: "assets/pilih-perangkat/monitor-cog.svg"
  };
  var params = new URLSearchParams(window.location.search);
  var kind = params.get("perangkat");
  var consultationTypes = ["kerusakan", "optimasi", "upgrade", "rekomendasi"];
  var consultationType = params.get("jenis");
  if (!consultationTypes.includes(consultationType)) consultationType = "optimasi";
  if (!Object.prototype.hasOwnProperty.call(labels, kind)) {
    window.location.replace("pilih-perangkat.html");
    return;
  }

  var typeLabel = labels[kind];
  document.getElementById("deviceTypeLabel").textContent = consultationLabels[consultationType];
  document.getElementById("deviceQuestion").textContent = typeLabel + " mana yang ingin dikonsultasikan?";
  document.getElementById("addDeviceLink").href = "akun.html?view=add-device&jenis=" +
    encodeURIComponent(kind) + "&perangkat=" + encodeURIComponent(kind) +
    "&jenisKonsultasi=" + encodeURIComponent(consultationType) + "&return=consultation";

  var list = document.getElementById("deviceList");
  var button = document.getElementById("startSearch");
  var selected = null;
  var items;
  try {
    items = window.KD.readList("devices").filter(function (item) { return item.kind === kind; });
  } catch (error) {
    list.textContent = error.message;
    return;
  }

  if (!items.length) {
    list.append(
      window.KD.element("div", "kd-empty-state", ""),
      window.KD.element("p", "kd-muted-copy", "Belum ada " + typeLabel.toLowerCase() + " terdaftar. Daftarkan perangkat terlebih dahulu untuk melanjutkan.")
    );
  } else {
    items.forEach(function (item, index) {
      var card = window.KD.element("button", "kd-model-card", "");
      card.type = "button";
      card.setAttribute("role", "radio");
      card.setAttribute("aria-checked", index === 0 ? "true" : "false");
      card.tabIndex = index === 0 ? 0 : -1;
      var image = document.createElement("img");
      image.src = icons[kind];
      image.alt = "";
      var copy = window.KD.element("span", "kd-saved-device-copy");
      copy.append(
        window.KD.element("strong", "", item.nickname || (item.brand + " " + item.model)),
        window.KD.element("small", "", item.brand + " · " + item.model)
      );
      var check = window.KD.element("span", "kd-model-check", "✓");
      card.append(image, copy, check);
      card.addEventListener("click", function () {
        selected = item;
        list.querySelectorAll(".kd-model-card").forEach(function (other) {
          var active = other === card;
          other.setAttribute("aria-checked", active ? "true" : "false");
          other.tabIndex = active ? 0 : -1;
        });
        button.disabled = false;
      });
      card.addEventListener("keydown", function (event) {
        var direction = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
        if (direction) {
          event.preventDefault();
          var cards = Array.prototype.slice.call(list.querySelectorAll(".kd-model-card"));
          var nextIndex = (cards.indexOf(card) + direction + cards.length) % cards.length;
          cards[nextIndex].click();
          cards[nextIndex].focus();
        }
      });
      list.append(card);
      if (index === 0) selected = item;
    });
    list.setAttribute("role", "radiogroup");
    list.setAttribute("aria-label", "Pilih perangkat " + typeLabel);
  }

  button.disabled = !selected;
  button.addEventListener("click", function () {
    if (!selected) return;
    try {
      window.KD.writeCurrent({
        jenis: consultationType,
        perangkat: kind,
        deviceId: selected.id,
        deviceLabel: selected.nickname || (selected.brand + " " + selected.model)
      });
      window.location.href = "mencari-teknisi.html";
    } catch (error) {
      list.append(window.KD.element("p", "kd-error-copy", error.message));
    }
  });
})();
