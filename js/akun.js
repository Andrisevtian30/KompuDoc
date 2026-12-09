// ====== Akun: Profil, Perangkat saya, Daftarkan perangkat ======
(function () {
  var user = window.KD.requireUser();
  if (!user) return;

  var LABEL = { hape: "Hape", laptop: "Laptop", komputer: "Komputer" };
  var ICON = {
    hape: "assets/akun/smartphone-22.svg",
    laptop: "assets/akun/laptop-22.svg",
    komputer: "assets/akun/monitor-cog-22.svg"
  };
  // Contoh yang ditampilkan saat memilih jenis perangkat (dari desain Figma)
  var CONTOH = {
    hape: { brand: "Google", model: "Pixel 8", nickname: "Misal: Hape pribadi" },
    laptop: { brand: "Lenovo", model: "ThinkPad E14", nickname: "Misal: Laptop kerja" },
    komputer: { brand: "ASUS", model: "ExpertCenter", nickname: "Misal: PC rumah" }
  };
  var JENIS = ["kerusakan", "optimasi", "upgrade", "rekomendasi"];

  var params = new URLSearchParams(window.location.search);
  var view = params.get("view") || "profile";
  if (!["profile", "devices", "add-device"].includes(view)) view = "profile";

  // Parameter alur konsultasi (dibawa dari halaman Pilih hape/laptop/komputer)
  var fromFlow = params.get("return") === "consultation";
  var flowKind = Object.prototype.hasOwnProperty.call(LABEL, params.get("perangkat")) ? params.get("perangkat") : null;
  var flowJenis = JENIS.includes(params.get("jenis")) ? params.get("jenis") : "optimasi";

  function flowQuery() {
    if (!fromFlow) return "";
    return "&return=consultation" + (flowKind ? "&perangkat=" + encodeURIComponent(flowKind) : "") +
      "&jenis=" + encodeURIComponent(flowJenis);
  }

  function initials(name) {
    var parts = name.trim().split(/\s+/).filter(Boolean);
    return (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase();
  }

  // ---------- Tab & tampilan ----------
  document.getElementById(view === "profile" ? "tabProfile" : "tabDevices").setAttribute("aria-current", "page");
  document.getElementById("tabDevices").href = "akun.html?view=devices" + flowQuery();
  var titles = { profile: "Profil", devices: "Perangkat saya", "add-device": "Daftarkan perangkat" };
  document.title = titles[view] + " - KompuDoc";

  // ---------- Profil ----------
  function renderProfile() {
    document.getElementById("viewProfile").hidden = false;
    document.getElementById("profileInitials").textContent = initials(user.username);
    document.getElementById("profileName").textContent = user.username;
    document.getElementById("profileUsername").textContent = user.username;
    document.getElementById("profileEmail").textContent = user.email;
    document.getElementById("logoutBtn").addEventListener("click", function () {
      try {
        window.KD.signOut();
      } catch (error) {
        document.getElementById("profileError").textContent = error.message;
      }
    });
  }

  // ---------- Perangkat saya ----------
  function deviceRow(item, items) {
    var name = item.nickname || (item.brand + " " + item.model);
    var row = window.KD.element("div", "kd-dev-row");
    var tile = window.KD.element("span", "kd-tile-42");
    var img = document.createElement("img");
    img.className = "kd-icon";
    img.src = ICON[item.kind];
    img.width = 22;
    img.height = 22;
    img.alt = "";
    tile.append(img);

    var copy = window.KD.element("div", "kd-dev-copy");
    copy.append(
      window.KD.element("p", "kd-dev-name", name),
      window.KD.element("p", "kd-dev-meta", item.brand + " · " + item.model)
    );

    var remove = window.KD.element("button", "kd-dev-remove", "Hapus");
    remove.type = "button";
    remove.setAttribute("aria-label", "Hapus " + name);
    remove.addEventListener("click", function () {
      if (!window.confirm("Hapus " + name + " dari akun?")) return;
      try {
        window.KD.writeList("devices", items.filter(function (other) { return other.id !== item.id; }));
        renderDevices();
      } catch (error) {
        document.getElementById("devicesError").textContent = error.message;
      }
    });

    row.append(tile, copy, remove);
    return row;
  }

  function renderDevices() {
    document.getElementById("viewDevices").hidden = false;
    document.getElementById("addDeviceLink").href = "akun.html?view=add-device" +
      (flowKind ? "&jenisPerangkat=" + encodeURIComponent(flowKind) : "") + flowQuery();

    if (fromFlow && flowKind) {
      var back = document.getElementById("backToFlow");
      back.href = "pilih-model.html?perangkat=" + encodeURIComponent(flowKind) + "&jenis=" + encodeURIComponent(flowJenis);
      back.hidden = false;
    }
    document.getElementById("savedNote").hidden = params.get("saved") !== "1";

    var items;
    try {
      items = window.KD.readList("devices");
    } catch (error) {
      document.getElementById("devicesError").textContent = error.message;
      return;
    }

    // Baris perangkat langsung menjadi anak kartu (jarak 16px seperti Figma)
    document.querySelectorAll(".kd-dev-groups > .kd-card").forEach(function (card) {
      var kind = card.dataset.kind;
      var group = items.filter(function (item) { return item.kind === kind; });
      card.querySelectorAll(".kd-dev-row, .kd-dev-empty").forEach(function (old) { old.remove(); });
      if (!group.length) {
        card.append(window.KD.element("p", "kd-dev-empty", "Belum ada " + LABEL[kind].toLowerCase() + " terdaftar."));
        return;
      }
      group.forEach(function (item) { card.append(deviceRow(item, items)); });
    });
  }

  // ---------- Daftarkan perangkat ----------
  function renderAdd() {
    document.getElementById("viewAdd").hidden = false;
    var backHref = "akun.html?view=devices" + flowQuery();
    document.getElementById("backToDevices").href = backHref;
    document.getElementById("cancelAdd").href = backHref;

    var form = document.getElementById("deviceForm");
    var brand = document.getElementById("deviceBrand");
    var model = document.getElementById("deviceModel");
    var nickname = document.getElementById("deviceNickname");
    var kindValue = document.getElementById("kindValue");
    var errorBox = document.getElementById("formError");
    var chips = Array.prototype.slice.call(document.querySelectorAll(".kd-kind-chip"));
    var edited = false;

    var start = params.get("jenisPerangkat");
    var selected = Object.prototype.hasOwnProperty.call(LABEL, start) ? start : "laptop";

    function pick(kind) {
      selected = kind;
      chips.forEach(function (chip) {
        chip.setAttribute("aria-pressed", chip.dataset.kind === kind ? "true" : "false");
      });
      kindValue.textContent = "Jenis perangkat · " + LABEL[kind];
      nickname.placeholder = CONTOH[kind].nickname;
      if (!edited) {
        brand.value = CONTOH[kind].brand;
        model.value = CONTOH[kind].model;
      }
    }

    [brand, model].forEach(function (field) {
      field.addEventListener("input", function () { edited = true; });
    });
    chips.forEach(function (chip) {
      chip.addEventListener("click", function () { pick(chip.dataset.kind); });
    });
    pick(selected);

    form.addEventListener("submit", function (event) {
      event.preventDefault();
      errorBox.textContent = "";
      var brandValue = brand.value.trim();
      var modelValue = model.value.trim();
      if (!brandValue || !modelValue) {
        errorBox.textContent = "Merek dan model wajib diisi.";
        (brandValue ? model : brand).focus();
        return;
      }
      try {
        var devices = window.KD.readList("devices");
        devices.push({
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
          kind: selected,
          brand: brandValue,
          model: modelValue,
          nickname: nickname.value.trim()
        });
        window.KD.writeList("devices", devices);
      } catch (error) {
        errorBox.textContent = error.message;
        return;
      }
      window.location.href = "akun.html?view=devices&saved=1" + flowQuery();
    });
  }

  if (view === "profile") renderProfile();
  else if (view === "devices") renderDevices();
  else renderAdd();
})();
