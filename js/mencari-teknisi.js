(function () {
  if (!window.KD.requireUser()) return;
  var current;
  try {
    current = window.KD.current();
  } catch (error) {
    document.getElementById("searchDevice").textContent = error.message;
    return;
  }
  if (!current || !current.deviceId) {
    window.location.replace("pilih-perangkat.html");
    return;
  }
  var detail = document.getElementById("searchDevice");
  detail.append(
    window.KD.element("span", "", "Perangkat konsultasi"),
    window.KD.element("strong", "", current.deviceLabel)
  );
})();
