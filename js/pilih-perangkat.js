// ====== Pilih perangkat konsultasi (Langkah 2 dari 3) ======
(function () {
  if (!window.KD.requireUser()) return;

  // Jenis konsultasi dari halaman menu. "optimasi" adalah tampilan di desain Figma.
  var JENIS = {
    kerusakan:   { label: "Kerusakan",         icon: "assets/menu-konsultasi/wrench.svg" },
    optimasi:    { label: "Optimasi performa", icon: "assets/pilih-perangkat/gauge.svg" },
    upgrade:     { label: "Upgrade perangkat", icon: "assets/menu-konsultasi/cpu.svg" },
    rekomendasi: { label: "Rekomendasi beli",  icon: "assets/menu-konsultasi/shopping-bag.svg" }
  };

  var LANGKAH_3 = {
    hape: "hape",
    laptop: "laptop",
    komputer: "komputer"
  };

  function baca(kunci) {
    try { return sessionStorage.getItem(kunci); } catch (err) { return null; }
  }

  function simpan(kunci, nilai) {
    try { sessionStorage.setItem(kunci, nilai); } catch (err) { /* storage diblokir */ }
  }

  // --- Chip jenis konsultasi ---
  var param = new URLSearchParams(window.location.search).get("jenis");
  var jenis = JENIS[param] ? param : (JENIS[baca("kompudocJenis")] ? baca("kompudocJenis") : "optimasi");
  simpan("kompudocJenis", jenis);

  if (jenis !== "optimasi") {
    document.getElementById("chipLabel").textContent = JENIS[jenis].label;
    document.getElementById("chipIcon").src = JENIS[jenis].icon;
  }

  // --- Pilihan perangkat (radio group) ---
  var pilihan = Array.prototype.slice.call(document.querySelectorAll(".kd-device"));
  var tersimpan = baca("kompudocPerangkat");
  var awal = pilihan.filter(function (el) { return el.dataset.perangkat === tersimpan; })[0];

  function pilih(target, fokus) {
    pilihan.forEach(function (el) {
      var aktif = el === target;
      el.setAttribute("aria-checked", aktif ? "true" : "false");
      el.tabIndex = aktif ? 0 : -1;
    });
    simpan("kompudocPerangkat", target.dataset.perangkat);
    if (fokus) target.focus();
  }

  if (awal) pilih(awal, false);

  pilihan.forEach(function (el, i) {
    el.addEventListener("click", function () { pilih(el, false); });
    el.addEventListener("keydown", function (e) {
      var arah = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
      if (!arah) return;
      e.preventDefault();
      pilih(pilihan[(i + arah + pilihan.length) % pilihan.length], true);
    });
  });

  function perangkatTerpilih() {
    var el = pilihan.filter(function (p) { return p.getAttribute("aria-checked") === "true"; })[0];
    return el ? el.dataset.perangkat : null;
  }

  // --- Lanjutkan ---
  document.getElementById("lanjutBtn").addEventListener("click", function () {
    var perangkat = perangkatTerpilih();
    if (!perangkat) return;
    simpan("kompudocKonsultasi", JSON.stringify({ jenis: jenis, perangkat: perangkat }));
    var tujuan = LANGKAH_3[perangkat];
    if (tujuan) {
      window.location.href = "pilih-model.html?perangkat=" + encodeURIComponent(tujuan) +
        "&jenis=" + encodeURIComponent(jenis);
    }
  });
})();
