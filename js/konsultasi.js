// ====== Menu utama konsultasi ======
(function () {
  // Nama pengguna dari sesi login (lihat js/login.js).
  // Kalau belum login, teks contoh dari desain ("Ardi", "AR") tetap ditampilkan.
  var data = null;
  try {
    data = sessionStorage.getItem("kompudocUser");
  } catch (err) {
    data = null; // storage diblokir browser
  }

  if (data) {
    try {
      var user = JSON.parse(data);
      var nama = String(user.username || "").trim();
      if (nama) {
        document.getElementById("welcomeName").textContent = nama;
        document.getElementById("avatarInitials").textContent = inisial(nama);
      }
    } catch (err) {
      // data sesi rusak: biarkan teks desain
    }
  }

  function inisial(nama) {
    var kata = nama.split(/\s+/).filter(Boolean);
    var hasil = kata.length > 1 ? kata[0][0] + kata[1][0] : nama.slice(0, 2);
    return hasil.toUpperCase();
  }

  // Simpan jenis konsultasi yang dipilih untuk halaman "Pilih perangkat".
  document.querySelectorAll(".kd-type-card").forEach(function (kartu) {
    kartu.addEventListener("click", function () {
      try {
        sessionStorage.setItem("kompudocJenis", kartu.dataset.jenis);
      } catch (err) {
        // tetap lanjut lewat parameter URL ?jenis=
      }
    });
  });
})();
