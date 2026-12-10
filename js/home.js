// ====== Home page ======
let data = null;
let storageOk = true;
try {
  data = sessionStorage.getItem("kompudocUser");
} catch (err) {
  storageOk = false; // storage diblokir browser
}

// Kalau belum login, kembalikan ke halaman login
if (storageOk && !data) {
  window.location.href = "index.html";
} else if (data) {
  const user = JSON.parse(data);
  document.getElementById("helloName").textContent = user.username;
  document.getElementById("helloEmail").textContent = user.email;
  document.getElementById("helloAvatar").textContent = user.username.slice(0, 2).toUpperCase();
}

// ====== Tab: Konsultasi / Troubleshooting / Riwayat ======
const API = window.KD_CONFIG.apiBase + "/api";
const panel = document.getElementById("panel");
const dashboard = document.getElementById("dashboard");
const email = data ? JSON.parse(data).email : "";
const token = data ? JSON.parse(data).token : "";

async function api(path, options = {}) {
  let res;
  try {
    res = await fetch(API + path, {
      ...options,
      headers: { "Content-Type": "application/json", "Authorization": "Bearer " + token },
    });
  } catch (err) {
    throw new Error("Server tidak dapat dihubungi. Pastikan backend berjalan.");
  }
  const body = await res.json().catch(() => ({}));
  if (!res.ok) { const e = new Error(body.error || "Terjadi kesalahan."); e.fields = body.fields; throw e; }
  return body;
}

// Pembantu DOM (pakai textContent, bukan innerHTML, agar aman dari XSS)
function el(tag, props = {}, ...children) {
  const node = Object.assign(document.createElement(tag), props);
  node.append(...children);
  return node;
}
function field(label, input, id) {
  return el("div", { className: "field" },
    el("label", { htmlFor: id, textContent: label }), input,
    el("small", { className: "err", id: id + "Err" }));
}
function show(...nodes) {
  dashboard.hidden = true;
  panel.hidden = false;
  panel.replaceChildren(...nodes);
}
function note(text, cls = "sub") { return el("p", { className: cls, textContent: text }); }
const fmtDate = (iso) => new Date(iso).toLocaleString("id-ID");

const tabs = {
  konsultasi: tabKonsultasi,
  troubleshooting: tabTroubleshooting,
  riwayat: tabRiwayat,
  profil: tabProfil,
};

function setActiveNav(view) {
  document.querySelectorAll(".nav-link").forEach((button) => {
    button.classList.toggle("active", button.dataset.view === view);
  });
}

function openTab(name, query) {
  setActiveNav(name === "riwayat" || name === "profil" ? name : "bantuan");
  Promise.resolve().then(() => tabs[name](query))
    .catch((err) => show(note(err.message, "err")));
}

function showDashboard() {
  setActiveNav("dashboard");
  dashboard.hidden = false;
  panel.hidden = true;
  loadRecentConsultations();
}

document.querySelectorAll("[data-view]").forEach((button) => {
  button.addEventListener("click", () => {
    if (button.dataset.view === "dashboard") showDashboard();
    else if (button.dataset.view === "bantuan") openTab("troubleshooting");
    else openTab(button.dataset.view);
  });
});

document.querySelectorAll("[data-tab]").forEach((button) => {
  button.addEventListener("click", () => openTab(button.dataset.tab, button.dataset.query));
});

async function loadRecentConsultations() {
  const recent = document.getElementById("recentConsultations");
  try {
    const { items } = await api("/riwayat?type=konsultasi&limit=1");
    const latest = items[0];
    if (!latest) {
      recent.replaceChildren(note("Belum ada konsultasi."));
      return;
    }

    const title = latest.answers.gejala || latest.answers.masalah || latest.deviceLabel;
    const status = latest.status === "open" ? "Menunggu teknisi" : latest.status;
    const date = new Date(latest.createdAt).toLocaleDateString("id-ID", {
      day: "numeric", month: "short", year: "numeric",
    });
    recent.replaceChildren(el("button", {
      type: "button",
      className: "recent-item",
      onclick: () => openTab("riwayat"),
    },
    el("span", { className: "recent-icon" },
      el("img", { src: "assets/menu-konsultasi/laptop.svg", alt: "" })),
    el("span", { className: "recent-copy" },
      el("strong", { textContent: title }),
      el("small", { textContent: `${status} · ${date}` })),
    el("span", { className: "recent-chevron", textContent: "›", "aria-hidden": "true" })));
  } catch (error) {
    recent.replaceChildren(note(error.message, "err"));
  }
}

async function tabKonsultasi() {
  show(note("Memuat..."));
  const devices = await api("/konsultasi/devices");
  const pick = el("select", { id: "device" }, el("option", { value: "", textContent: "Pilih perangkat..." }),
    ...devices.map((d) => el("option", { value: d.key, textContent: d.label })));
  const formBox = el("div");
  show(el("h3", { textContent: "Konsultasi dengan teknisi" }), field("Jenis perangkat", pick, "device"), formBox);

  pick.addEventListener("change", async () => {
    formBox.replaceChildren();
    if (!pick.value) return;
    try {
      const { questions } = await api(`/konsultasi/devices/${pick.value}/form`);
      formBox.replaceChildren(buildForm(pick.value, questions));
    } catch (err) { formBox.replaceChildren(note(err.message, "err")); }
  });
}

function buildForm(device, questions) {
  const form = el("form", { noValidate: true });
  for (const q of questions) {
    let input;
    if (q.type === "select") {
      input = el("select", { id: q.id }, el("option", { value: "", textContent: "Pilih..." }),
        ...q.options.map((o) => el("option", { value: o, textContent: o })));
    } else {
      input = el(q.type === "textarea" ? "textarea" : "input", { id: q.id, maxLength: q.maxLength || 500 });
    }
    form.append(field(q.required === false ? q.label + " (opsional)" : q.label, input, q.id));
  }
  const status = el("small", { className: "err" });
  form.append(el("button", { type: "submit", className: "btn", textContent: "Kirim ke teknisi" }), status);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const answers = {};
    questions.forEach((q) => { answers[q.id] = form.querySelector("#" + q.id).value; });
    try {
      const ticket = await api("/konsultasi", { method: "POST", body: JSON.stringify({ device, answers }) });
      show(note(`Konsultasi #${ticket.id} terkirim. Teknisi kami akan menanganinya.`, "ok"));
    } catch (err) {
      status.textContent = err.message;
      questions.forEach((q) => {
        const msg = err.fields?.[q.id] || "";
        form.querySelector("#" + q.id + "Err").textContent = msg;
        form.querySelector("#" + q.id).classList.toggle("invalid", Boolean(msg));
      });
    }
  });
  return form;
}

async function tabTroubleshooting(initialQuery = "") {
  const devices = await api("/konsultasi/devices");
  const pick = el("select", { id: "tsDevice" }, el("option", { value: "", textContent: "Semua perangkat" }),
    ...devices.map((d) => el("option", { value: d.key, textContent: d.label })));
  const q = el("input", { id: "tsQuery", value: initialQuery, placeholder: "mis. tidak mau menyala", maxLength: 200 });
  const results = el("div", { className: "field" });
  const form = el("form", { noValidate: true },
    field("Perangkat", pick, "tsDevice"), field("Masalah", q, "tsQuery"),
    el("button", { type: "submit", className: "btn", textContent: "Cari solusi" }));
  show(el("h3", { textContent: "Troubleshooting" }), form, results);

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    results.replaceChildren(note("Mencari di internet..."));
    try {
      const params = new URLSearchParams({ q: q.value.trim() });
      if (pick.value) params.set("device", pick.value);
      const { results: found } = await api("/troubleshooting?" + params);
      results.replaceChildren(...(found.length
        ? found.map((r) => el("div", { className: "item" },
            el("strong", { textContent: r.title }),
            el("p", { textContent: r.solution }),
            el("a", { href: r.url, target: "_blank", rel: "noopener noreferrer", textContent: "Sumber: " + r.source })))
        : [note("Tidak ada solusi yang ditemukan. Coba kata kunci lain atau gunakan Konsultasi.")]));
    } catch (err) { results.replaceChildren(note(err.message, "err")); }
  });
}

async function tabRiwayat() {
  show(note("Memuat..."));
  const { items } = await api("/riwayat");
  show(el("h3", { textContent: "Riwayat" }), ...(items.length
    ? items.map((i) => el("div", { className: "item" },
        el("strong", { textContent: i.type === "konsultasi"
          ? `Konsultasi #${i.id} - ${i.deviceLabel ?? ""} (${i.status})`
          : `Troubleshooting - ${i.query}` }),
        i.type === "konsultasi" ? el("p", { textContent: i.answers.masalah ?? "" }) : "",
        el("span", { className: "sub", textContent: fmtDate(i.createdAt) })))
    : [note("Belum ada riwayat.")]));
}

function tabProfil() {
  const user = data ? JSON.parse(data) : {};
  const logoutButton = el("button", { type: "button", className: "btn ghost", textContent: "Logout" });
  logoutButton.addEventListener("click", logout);
  show(
    el("h3", { textContent: "Profil" }),
    el("div", { className: "profile-card" },
      el("span", { className: "avatar", textContent: (user.username || "U").slice(0, 2).toUpperCase() }),
      el("div", {},
        el("strong", { textContent: user.username || "Pengguna" }),
        el("p", { className: "sub", textContent: user.email || "" }))),
    logoutButton,
  );
}

function logout() {
  try { sessionStorage.removeItem("kompudocUser"); } catch (err) {}
  window.location.href = "index.html";
}

document.getElementById("logoutBtn").addEventListener("click", logout);
loadRecentConsultations();
