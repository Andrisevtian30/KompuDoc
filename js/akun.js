(function () {
  var user = window.KD.requireUser();
  if (!user) return;

  var content = document.getElementById("accountContent");
  var params = new URLSearchParams(window.location.search);
  var view = params.get("view") || "profile";
  var labels = { hape: "Hape", laptop: "Laptop", komputer: "Komputer" };
  if (!["profile", "devices", "add-device"].includes(view)) view = "profile";

  document.querySelectorAll("[data-account-tab]").forEach(function (tab) {
    if (tab.dataset.accountTab === view) tab.setAttribute("aria-current", "page");
  });

  function showError(message) {
    var error = window.KD.element("p", "kd-error-copy", message);
    content.replaceChildren(error);
  }

  function heading(title, description) {
    var section = window.KD.element("header", "kd-section-heading");
    section.append(
      window.KD.element("h1", "", title),
      window.KD.element("p", "kd-muted-copy", description)
    );
    return section;
  }

  function infoRow(label, value) {
    var row = window.KD.element("div", "kd-info-row");
    row.append(window.KD.element("span", "kd-info-icon", "◎"));
    var text = window.KD.element("div");
    text.append(window.KD.element("small", "", label), window.KD.element("strong", "", value));
    row.append(text);
    return row;
  }

  function renderProfile() {
    var layout = window.KD.element("div", "kd-profile-layout");
    var primary = window.KD.element("div", "kd-profile-primary");
    var profile = window.KD.element("section", "kd-profile-banner");
    var initials = user.username.trim().split(/\s+/).slice(0, 2).map(function (part) { return part[0]; }).join("");
    profile.append(
      window.KD.element("span", "kd-profile-avatar", initials.toUpperCase()),
      window.KD.element("div", "", "")
    );
    profile.lastChild.append(
      window.KD.element("strong", "", user.username),
      window.KD.element("small", "", "Pengguna KompuDoc")
    );

    var account = window.KD.element("section", "kd-panel-card");
    account.append(window.KD.element("h2", "", "Informasi akun"));
    account.append(infoRow("Nama profil", user.username), infoRow("Email akun", user.email));
    primary.append(profile, account);

    var aside = window.KD.element("aside", "kd-profile-aside");
    var devices = window.KD.element("section", "kd-panel-card");
    devices.append(
      window.KD.element("span", "kd-square-icon", "▣"),
      window.KD.element("h2", "", "Perangkat saya"),
      window.KD.element("p", "kd-muted-copy", "Lihat perangkat terdaftar atau daftarkan perangkat baru.")
    );
    var manage = window.KD.element("a", "kd-small-button", "Kelola perangkat");
    manage.href = "akun.html?view=devices";
    devices.append(manage);

    var session = window.KD.element("section", "kd-panel-card");
    session.append(
      window.KD.element("h2", "", "Sesi akun"),
      window.KD.element("p", "kd-muted-copy", "Keluar dari akun KompuDoc di perangkat ini.")
    );
    var logout = window.KD.element("button", "kd-small-button kd-button-secondary", "Keluar");
    logout.type = "button";
    logout.addEventListener("click", function () {
      try {
        window.KD.signOut();
      } catch (error) {
        showError(error.message);
      }
    });
    session.append(logout);
    aside.append(devices, session);
    layout.append(primary, aside);
    content.replaceChildren(heading("Profil", "Lihat informasi akun dan kelola perangkatmu."), layout);
  }

  function renderDevices() {
    var items;
    try {
      items = window.KD.readList("devices");
    } catch (error) {
      showError(error.message);
      return;
    }

    var list = window.KD.element("div", "kd-device-groups");
    ["hape", "laptop", "komputer"].forEach(function (kind) {
      var groupItems = items.filter(function (item) { return item.kind === kind; });
      var group = window.KD.element("section", "kd-device-group");
      var title = window.KD.element("h2", "", labels[kind]);
      var count = window.KD.element("span", "kd-count-badge", String(groupItems.length));
      title.append(count);
      group.append(title);
      if (!groupItems.length) {
        group.append(window.KD.element("p", "kd-muted-copy", "Belum ada perangkat terdaftar."));
      } else {
        groupItems.forEach(function (item) {
          var row = window.KD.element("article", "kd-saved-device");
          var icon = window.KD.element("span", "kd-device-tile");
          var image = document.createElement("img");
          image.src = item.kind === "hape" ? "assets/pilih-perangkat/smartphone.svg" :
            item.kind === "laptop" ? "assets/pilih-perangkat/laptop.svg" : "assets/pilih-perangkat/monitor-cog.svg";
          image.alt = "";
          icon.append(image);
          var details = window.KD.element("span", "kd-saved-device-copy");
          details.append(
            window.KD.element("strong", "", item.nickname || (item.brand + " " + item.model)),
            window.KD.element("small", "", item.brand + " · " + item.model)
          );
          var remove = window.KD.element("button", "kd-text-button", "Hapus");
          remove.type = "button";
          remove.setAttribute("aria-label", "Hapus " + (item.nickname || item.model));
          remove.addEventListener("click", function () {
            if (!window.confirm("Hapus perangkat ini dari akun?")) return;
            try {
              window.KD.writeList("devices", items.filter(function (other) { return other.id !== item.id; }));
              renderDevices();
            } catch (error) {
              showError(error.message);
            }
          });
          row.append(icon, details, remove);
          group.append(row);
        });
      }
      list.append(group);
    });

    var add = window.KD.element("a", "kd-primary-button", "Daftarkan perangkat");
    add.href = "akun.html?view=add-device";
    content.replaceChildren(heading("Perangkat saya", "Simpan perangkatmu agar mudah dipilih saat konsultasi."), list, add);
  }

  function renderAddDevice() {
    var form = document.createElement("form");
    form.className = "kd-device-form";
    var kind = params.get("jenis");
    var selectedKind = Object.prototype.hasOwnProperty.call(labels, kind) ? kind : "laptop";
    var choices = window.KD.element("div", "kd-kind-choices");
    choices.setAttribute("role", "group");
    choices.setAttribute("aria-label", "Jenis perangkat");

    ["hape", "laptop", "komputer"].forEach(function (key) {
      var choice = window.KD.element("button", "kd-kind-choice", labels[key]);
      choice.type = "button";
      choice.setAttribute("aria-pressed", key === selectedKind ? "true" : "false");
      choice.addEventListener("click", function () {
        selectedKind = key;
        choices.querySelectorAll("button").forEach(function (button) {
          button.setAttribute("aria-pressed", button.textContent === labels[key] ? "true" : "false");
        });
      });
      choices.append(choice);
    });

    var brand = document.createElement("input");
    brand.id = "deviceBrand";
    brand.maxLength = 60;
    brand.required = true;
    brand.placeholder = "Contoh: Lenovo";
    var model = document.createElement("input");
    model.id = "deviceModel";
    model.maxLength = 80;
    model.required = true;
    model.placeholder = "Contoh: ThinkPad E14";
    var nickname = document.createElement("input");
    nickname.id = "deviceNickname";
    nickname.maxLength = 60;
    nickname.placeholder = "Misal: Laptop kerja (opsional)";
    var error = window.KD.element("p", "kd-error-copy", "");
    error.setAttribute("role", "alert");
    var actions = window.KD.element("div", "kd-form-actions");
    var cancel = window.KD.element("a", "kd-small-button kd-button-secondary", "Batal");
    cancel.href = "akun.html?view=devices";
    var submit = window.KD.element("button", "kd-primary-button", "Simpan perangkat");
    submit.type = "submit";
    actions.append(cancel, submit);
    var kindLabel = window.KD.element("label", "", "Jenis perangkat");
    kindLabel.htmlFor = "deviceKind";
    choices.id = "deviceKind";
    choices.tabIndex = 0;
    var brandLabel = window.KD.element("label", "", "Merek");
    brandLabel.htmlFor = brand.id;
    var modelLabel = window.KD.element("label", "", "Model");
    modelLabel.htmlFor = model.id;
    var nicknameLabel = window.KD.element("label", "", "Nama panggilan (opsional)");
    nicknameLabel.htmlFor = nickname.id;
    form.append(
      kindLabel, choices, brandLabel, brand, modelLabel, model,
      nicknameLabel, nickname, error, actions
    );
    form.addEventListener("submit", function (event) {
      event.preventDefault();
      if (!form.reportValidity()) return;
      try {
        var devices = window.KD.readList("devices");
        devices.push({
          id: Date.now().toString(36) + Math.random().toString(36).slice(2, 8),
          kind: selectedKind,
          brand: brand.value.trim(),
          model: model.value.trim(),
          nickname: nickname.value.trim()
        });
        window.KD.writeList("devices", devices);
        if (params.get("return") === "consultation") {
          var returnKind = params.get("perangkat");
          var returnType = params.get("jenisKonsultasi");
          if (!Object.prototype.hasOwnProperty.call(labels, returnKind)) returnKind = selectedKind;
          if (!["kerusakan", "optimasi", "upgrade", "rekomendasi"].includes(returnType)) returnType = "optimasi";
          window.location.href = "pilih-model.html?perangkat=" + encodeURIComponent(returnKind) +
            "&jenis=" + encodeURIComponent(returnType);
        } else {
          window.location.href = "akun.html?view=devices";
        }
      } catch (saveError) {
        error.textContent = saveError.message;
      }
    });
    var layout = window.KD.element("div", "kd-add-device-layout");
    var note = window.KD.element("aside", "kd-panel-card kd-form-note");
    note.append(
      window.KD.element("span", "kd-square-icon", "⌁"),
      window.KD.element("h2", "", "Daftarkan perangkatmu"),
      window.KD.element("p", "kd-muted-copy", "Hape, laptop, dan komputer bisa kamu simpan di satu tempat. Coba pilih jenis perangkat, lalu simpan detail yang dikenali.")
    );
    layout.append(form, note);
    content.replaceChildren(heading("Daftarkan perangkat", "Simpan detail perangkat agar mudah dipilih saat konsultasi."), layout);
  }

  try {
    if (view === "profile") renderProfile();
    else if (view === "devices") renderDevices();
    else renderAddDevice();
  } catch (error) {
    showError(error.message);
  }
})();
