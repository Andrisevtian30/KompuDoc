// ====== Chat dengan teknisi ======
// Mode demo: pesan disimpan di browser ini (per perangkat) dan belum
// dikirim ke teknisi.
(function () {
  var user = window.KD.requireUser();
  if (!user) return;

  var log = document.getElementById("chatLog");
  var form = document.getElementById("chatForm");
  var input = document.getElementById("chatInput");

  function showError(message) {
    var old = log.querySelector(".kd-chat-error");
    if (old) old.remove();
    log.append(window.KD.element("p", "kd-chat-error", message));
    log.scrollTop = log.scrollHeight;
  }

  var current;
  try {
    current = window.KD.current();
  } catch (error) {
    showError(error.message);
    return;
  }
  document.getElementById("chatDeviceName").textContent =
    current && current.deviceLabel ? current.deviceLabel : "Belum dipilih";

  var key = "chat-" + (current && current.deviceId ? current.deviceId : "bantuan");
  var messages;
  try {
    messages = window.KD.readList(key);
  } catch (error) {
    showError(error.message);
    return;
  }

  function bubble(message) {
    var row = window.KD.element("div", "kd-chat-msg kd-chat-msg--me");
    var box = window.KD.element("div", "kd-chat-bubble");
    var time = new Date(message.createdAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" });
    box.append(
      window.KD.element("p", "kd-chat-bubble-name", "Kamu · " + time),
      window.KD.element("p", "kd-chat-bubble-text", message.text)
    );
    row.append(box);
    return row;
  }

  messages.forEach(function (message) { log.append(bubble(message)); });
  log.scrollTop = log.scrollHeight;

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    var text = input.value.trim();
    if (!text) return;
    var message = { text: text, createdAt: new Date().toISOString() };
    try {
      window.KD.writeList(key, messages.concat(message));
    } catch (error) {
      showError(error.message);
      return;
    }
    messages.push(message);
    log.append(bubble(message));
    input.value = "";
    input.focus();
    log.scrollTop = log.scrollHeight;
  });
})();
