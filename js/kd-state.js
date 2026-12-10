(function () {
  function readSession(key) {
    try {
      return sessionStorage.getItem(key);
    } catch (error) {
      throw new Error("Penyimpanan sesi browser tidak tersedia.");
    }
  }

  function currentUser() {
    var raw = readSession("kompudocUser");
    if (!raw) return null;
    try {
      var user = JSON.parse(raw);
      if (!user || typeof user.email !== "string" || typeof user.username !== "string") {
        throw new Error("Format sesi akun tidak valid.");
      }
      return user;
    } catch (error) {
      throw new Error("Data sesi akun rusak. Silakan masuk kembali.");
    }
  }

  function requireUser() {
    var user = currentUser();
    if (!user) {
      window.location.replace("index.html");
      return null;
    }
    return user;
  }

  function storageKey(area) {
    var user = currentUser();
    if (!user) throw new Error("Silakan masuk untuk melihat data akun.");
    return "kompudoc:" + user.email.toLowerCase() + ":" + area;
  }

  function readList(area) {
    var raw;
    try {
      raw = localStorage.getItem(storageKey(area));
    } catch (error) {
      throw new Error("Penyimpanan browser tidak tersedia.");
    }
    if (!raw) return [];
    try {
      var items = JSON.parse(raw);
      if (!Array.isArray(items) || items.some(function (item) {
        if (!item || typeof item !== "object" || Array.isArray(item)) return true;
        if (area === "devices") {
          return typeof item.id !== "string" ||
            !["hape", "laptop", "komputer"].includes(item.kind) ||
            typeof item.brand !== "string" ||
            typeof item.model !== "string" ||
            typeof item.nickname !== "string";
        }
        if (area.indexOf("chat-") === 0) {
          return typeof item.text !== "string" || typeof item.createdAt !== "string";
        }
        return false;
      })) throw new Error("Format daftar tidak valid.");
      return items;
    } catch (error) {
      throw new Error("Data tersimpan tidak dapat dibaca. Hapus data KompuDoc dari penyimpanan browser lalu coba lagi.");
    }
  }

  function writeList(area, items) {
    try {
      localStorage.setItem(storageKey(area), JSON.stringify(items));
    } catch (error) {
      throw new Error("Data tidak dapat disimpan. Periksa ruang penyimpanan browser.");
    }
  }

  function readCurrent() {
    var raw = readSession("kompudocKonsultasi");
    if (!raw) return null;
    try {
      var value = JSON.parse(raw);
      if (!value || typeof value !== "object" || Array.isArray(value)) {
        throw new Error("Data bukan objek.");
      }
      return value;
    } catch (error) {
      throw new Error("Data konsultasi aktif tidak valid. Mulai konsultasi baru.");
    }
  }

  function writeCurrent(value) {
    try {
      sessionStorage.setItem("kompudocKonsultasi", JSON.stringify(value));
    } catch (error) {
      throw new Error("Sesi konsultasi tidak dapat disimpan. Aktifkan penyimpanan browser.");
    }
  }

  async function api(path, options) {
    var user = currentUser();
    if (!user || typeof user.token !== "string") {
      signOut();
      throw new Error("Silakan masuk untuk melanjutkan.");
    }
    var response;
    try {
      response = await fetch("https://kompudoc-production.up.railway.app/api" + path, Object.assign({}, options, {
        headers: Object.assign(
          { "Content-Type": "application/json", "Authorization": "Bearer " + user.token },
          options && options.headers
        )
      }));
    } catch (error) {
      throw new Error("Server tidak dapat dihubungi. Pastikan backend berjalan.");
    }
    var body;
    try {
      body = await response.json();
    } catch (error) {
      throw new Error("Respons server tidak dapat dibaca.");
    }
    if (response.status === 401) {
      signOut();
      throw new Error(body.error || "Sesi berakhir. Silakan masuk kembali.");
    }
    if (!response.ok) throw new Error(body.error || "Permintaan gagal.");
    return body;
  }

  function element(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
  }

  function signOut() {
    try {
      sessionStorage.removeItem("kompudocUser");
      sessionStorage.removeItem("kompudocKonsultasi");
    } catch (error) {
      throw new Error("Sesi tidak dapat dihapus dari browser.");
    }
    window.location.href = "index.html";
  }

  window.KD = {
    api: api,
    current: readCurrent,
    element: element,
    readList: readList,
    requireUser: requireUser,
    signOut: signOut,
    user: currentUser,
    writeCurrent: writeCurrent,
    writeList: writeList
  };
})();
