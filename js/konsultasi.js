(function () {
  var user = window.KD.requireUser();
  if (!user) return;

  function initials(name) {
    var parts = name.trim().split(/\s+/).filter(Boolean);
    return (parts.length > 1 ? parts[0][0] + parts[1][0] : name.slice(0, 2)).toUpperCase();
  }

  document.getElementById("welcomeName").textContent = user.username;
  document.getElementById("avatarInitials").textContent = initials(user.username);

  document.querySelectorAll(".kd-type-card").forEach(function (card) {
    card.addEventListener("click", function () {
      try {
        sessionStorage.setItem("kompudocJenis", card.dataset.jenis);
      } catch (error) {
        // The jenis query parameter still carries the selection.
      }
    });
  });

  document.getElementById("notifBtn").addEventListener("click", function () {
    window.alert("Belum ada notifikasi baru.");
  });

  window.KD.api("/riwayat?type=konsultasi&limit=1").then(function (response) {
    var latest = response.items[0];
    if (!latest) {
      document.getElementById("recentName").textContent = "Belum ada konsultasi";
      document.getElementById("recentMeta").textContent = "Konsultasi yang kamu mulai akan muncul di sini.";
      return;
    }

    var answers = latest.answers || {};
    var title = answers.gejala || answers.masalah || latest.deviceLabel;
    var created = new Date(latest.createdAt);
    document.getElementById("recentName").textContent = title;
    document.getElementById("recentMeta").textContent =
      (latest.status === "open" ? "Menunggu teknisi" : latest.status) + " · " +
      created.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric" });
  }).catch(function (error) {
    document.getElementById("recentName").textContent = "Riwayat belum dapat dimuat";
    document.getElementById("recentMeta").textContent = error.message;
  });
})();
