// ====== Skala frame desain ======
// Desain Figma berukuran 1440 x 960. Agar seluruh frame terlihat di layar yang
// lebih kecil, frame diperkecil secara proporsional (tata letak tidak berubah).
(function () {
  var LEBAR = 1440;
  var TINGGI = 960;
  var JARAK = 16; // sama dengan padding body di css/konsultasi.css

  function sesuaikan() {
    var skala = Math.min(
      1,
      (window.innerWidth - JARAK * 2) / LEBAR,
      (window.innerHeight - JARAK * 2) / TINGGI
    );
    document.documentElement.style.setProperty("--kd-scale", String(Math.max(skala, 0.25)));
  }

  sesuaikan();
  window.addEventListener("resize", sesuaikan);
})();
