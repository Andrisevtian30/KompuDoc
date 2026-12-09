// ====== Pilih hape / laptop / komputer (Langkah 3 dari 3) ======
(function () {
  var user = window.KD.requireUser();
  if (!user) return;

  // Ikon 15px (label) dan 41px (kartu) dari Figma. Ikon laptop & monitor-cog
  // memakai SVG 42px yang sama dengan halaman Pilih perangkat; di Figma ukuran
  // 15/41px adalah ikon yang sama yang diperkecil (garis ikut menipis).
  var KIND = {
    hape:     { label: "Hape",     small: "assets/alur/smartphone-15.svg",       large: "assets/alur/smartphone-41.svg" },
    laptop:   { label: "Laptop",   small: "assets/pilih-perangkat/laptop.svg",      large: "assets/pilih-perangkat/laptop.svg" },
    komputer: { label: "Komputer", small: "assets/pilih-perangkat/monitor-cog.svg", large: "assets/pilih-perangkat/monitor-cog.svg" }
  };
  var JENIS = ["kerusakan", "optimasi", "upgrade", "rekomendasi"];

  var params = new URLSearchParams(window.location.search);
  var kind = params.get("perangkat");
  var jenis = params.get("jenis");
  if (!JENIS.includes(jenis)) jenis = "optimasi";
  if (!Object.prototype.hasOwnProperty.call(KIND, kind)) {
    window.location.replace("pilih-perangkat.html");
    return;
  }

  var info = KIND[kind];
  document.title = "Pilih " + info.label.toLowerCase() + " - KompuDoc";
  document.getElementById("kindIcon").src = info.small;
  document.getElementById("kindLabel").textContent = info.label;
  document.getElementById("kindQuestion").textContent = info.label + " mana yang ingin dikonsultasikan?";
  document.getElementById("backLink").href = "pilih-perangkat.html?jenis=" + encodeURIComponent(jenis);
  document.getElementById("devicesLink").href = "akun.html?view=devices&return=consultation" +
    "&perangkat=" + encodeURIComponent(kind) + "&jenis=" + encodeURIComponent(jenis);

  var list = document.getElementById("deviceList");
  var items;
  try {
    items = window.KD.readList("devices").filter(function (item) { return item.kind === kind; });
  } catch (error) {
    list.append(window.KD.element("p", "kd-pm-empty", error.message));
    return;
  }

  if (!items.length) {
    list.append(window.KD.element("p", "kd-pm-empty",
      "Belum ada " + info.label.toLowerCase() + " terdaftar. Tambahkan dulu dari tab Perangkat saya."));
    return;
  }

  function image(src, size) {
    var img = document.createElement("img");
    img.className = "kd-icon";
    img.src = src;
    img.width = size;
    img.height = size;
    img.alt = "";
    return img;
  }

  items.forEach(function (item) {
    var name = item.nickname || (item.brand + " " + item.model);
    var card = window.KD.element("button", "kd-pm-card");
    card.type = "button";
    card.setAttribute("aria-label", "Pilih " + name);

    var art = window.KD.element("span", "kd-pm-art");
    art.append(image(info.large, 41));

    var copy = window.KD.element("span", "kd-pm-copy");
    copy.append(
      window.KD.element("span", "kd-pm-name", name),
      window.KD.element("span", "kd-pm-meta", item.brand + " · " + item.model)
    );

    var go = window.KD.element("span", "kd-pm-go");
    go.append(image("assets/alur/chevron-right-18.svg", 18));

    card.append(art, copy, go);
    card.addEventListener("click", function () {
      try {
        window.KD.writeCurrent({
          jenis: jenis,
          perangkat: kind,
          deviceId: item.id,
          deviceLabel: name
        });
        window.location.href = "mencari-teknisi.html";
      } catch (error) {
        list.append(window.KD.element("p", "kd-pm-empty", error.message));
      }
    });
    list.append(card);
  });
})();
