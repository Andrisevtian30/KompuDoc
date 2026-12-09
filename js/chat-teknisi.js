(function () {
  var user = window.KD.requireUser();
  if (!user) return;

  var current;
  try {
    current = window.KD.current();
  } catch (error) {
    document.getElementById("chatMessages").textContent = error.message;
    return;
  }
  var deviceName = current && current.deviceLabel ? current.deviceLabel : "Belum dipilih";
  document.getElementById("chatDeviceName").textContent = deviceName;

  var key = "chat-" + (current && current.deviceId ? current.deviceId : "bantuan");
  var messages;
  try {
    messages = window.KD.readList(key);
  } catch (error) {
    document.getElementById("chatMessages").textContent = error.message;
    return;
  }

  var panel = document.getElementById("chatMessages");
  function render() {
    panel.replaceChildren();
    var greeting = window.KD.element("p", "kd-chat-greeting", "Halo! Ceritakan kendala yang kamu alami agar teknisi dapat membantu.");
    panel.append(greeting);
    messages.forEach(function (message) {
      var bubble = window.KD.element("p", "kd-chat-bubble kd-chat-bubble--user", message.text);
      bubble.append(window.KD.element("small", "", new Date(message.createdAt).toLocaleTimeString("id-ID", {
        hour: "2-digit", minute: "2-digit"
      })));
      panel.append(bubble);
    });
  }
  render();

  document.getElementById("chatForm").addEventListener("submit", function (event) {
    event.preventDefault();
    var input = document.getElementById("chatInput");
    var text = input.value.trim();
    if (!text) return;
    messages.push({ text: text, createdAt: new Date().toISOString() });
    try {
      window.KD.writeList(key, messages);
      input.value = "";
      render();
      input.focus();
      panel.scrollTop = panel.scrollHeight;
    } catch (error) {
      panel.append(window.KD.element("p", "kd-error-copy", error.message));
    }
  });
})();
