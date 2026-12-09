// ====== Login & daftar akun ======
const form = document.getElementById("loginForm");
const submitButton = document.getElementById("submitBtn");
const authSwitch = document.getElementById("authSwitch");
const authMessage = document.getElementById("authMessage");
const emailField = document.getElementById("emailField");
const authPrompt = document.getElementById("authPrompt");
const authToast = document.getElementById("authToast");
const rememberMe = document.getElementById("rememberMe");
const REMEMBER_KEY = "kompudocRememberUsername";
let mode = "login";
let toastTimer = null;

const TEXT = {
  login: {
    title: "Masuk ke Akun",
    subtitle: "Silakan masukkan kredensial Anda untuk memulai sesi troubleshooting",
    submit: "Continue",
    prompt: "Belum punya akun?",
    switchLabel: "Daftar Sekarang",
  },
  register: {
    title: "Buat Akun Baru",
    subtitle: "Daftarkan email, username, dan kata sandi untuk mulai konsultasi",
    submit: "Buat akun",
    prompt: "Sudah punya akun?",
    switchLabel: "Masuk",
  },
};

function toast(message) {
  authToast.textContent = message;
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => { authToast.textContent = ""; }, 4000);
}

function setErr(field, msg) {
  document.getElementById(field + "Err").textContent = msg;
  document.getElementById(field + "Wrap").classList.toggle("is-invalid", Boolean(msg));
  document.getElementById(field).setAttribute("aria-invalid", msg ? "true" : "false");
}

function validate() {
  const email = document.getElementById("email").value.trim();
  const username = document.getElementById("username").value.trim();
  const password = document.getElementById("password").value;
  const errors = {};

  if (mode === "register") {
    if (!email) errors.email = "Email wajib diisi.";
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) errors.email = "Format email belum benar.";
  }

  if (!username) errors.username = "Username wajib diisi.";
  else if (username.length < 3 || username.length > 32) errors.username = "Username harus berisi 3-32 karakter.";

  if (!password) errors.password = "Password wajib diisi.";
  else if (password.length < 6 || password.length > 128) errors.password = "Password harus berisi 6-128 karakter.";

  ["email", "username", "password"].forEach((field) => setErr(field, errors[field] || ""));
  if (Object.keys(errors).length) return null;
  return mode === "register" ? { email, username, password } : { username, password };
}

function setMode(nextMode) {
  mode = nextMode;
  const text = TEXT[mode];
  emailField.hidden = mode === "login";
  document.getElementById("authTitle").textContent = text.title;
  document.getElementById("authSubtitle").textContent = text.subtitle;
  submitButton.textContent = text.submit;
  authPrompt.textContent = text.prompt;
  authSwitch.textContent = text.switchLabel;
  document.getElementById("password").autocomplete = mode === "login" ? "current-password" : "new-password";
  authMessage.textContent = "";
  ["email", "username", "password"].forEach((field) => setErr(field, ""));
}

// ---------- Remember Me: simpan username di browser ini ----------
function readRemembered() {
  try {
    return localStorage.getItem(REMEMBER_KEY);
  } catch (error) {
    return null;
  }
}

function writeRemembered(username) {
  try {
    if (username) localStorage.setItem(REMEMBER_KEY, username);
    else localStorage.removeItem(REMEMBER_KEY);
  } catch (error) {
    // Penyimpanan diblokir: fitur ini dilewati tanpa mengganggu login.
  }
}

const remembered = readRemembered();
if (remembered) document.getElementById("username").value = remembered;

rememberMe.addEventListener("click", () => {
  const on = rememberMe.getAttribute("aria-checked") !== "true";
  rememberMe.setAttribute("aria-checked", on ? "true" : "false");
  if (!on) writeRemembered("");
});

authSwitch.addEventListener("click", () => setMode(mode === "login" ? "register" : "login"));

form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const user = validate();
  if (!user) return;

  submitButton.disabled = true;
  authSwitch.disabled = true;
  authMessage.textContent = "";

  try {
    const response = await fetch(`https://kompudoc-production.up.railway.app/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(user),
    });
    const result = await response.json();
    if (!response.ok) {
      if (result.fields) {
        Object.entries(result.fields).forEach(([field, message]) => {
          if (document.getElementById(field + "Err")) setErr(field, message);
        });
      }
      throw new Error(result.error || "Permintaan akun gagal.");
    }

    try {
      sessionStorage.setItem("kompudocUser", JSON.stringify(result));
    } catch (error) {
      throw new Error("Akun berhasil diproses, tetapi browser tidak dapat menyimpan sesi. Aktifkan penyimpanan browser lalu coba login.");
    }
    writeRemembered(rememberMe.getAttribute("aria-checked") === "true" ? user.username : "");
    window.location.href = "konsultasi.html";
  } catch (error) {
    authMessage.textContent = error instanceof TypeError
      ? "Server tidak dapat dihubungi. Pastikan backend berjalan."
      : error.message;
  } finally {
    submitButton.disabled = false;
    authSwitch.disabled = false;
  }
});

document.getElementById("forgotPassword").addEventListener("click", () => {
  toast("Pemulihan kata sandi belum tersedia. Hubungi admin KompuDoc.");
});

document.getElementById("googleBtn").addEventListener("click", () => {
  toast("Masuk dengan Google belum tersedia. Gunakan username dan kata sandi.");
});

document.getElementById("supportBtn").addEventListener("click", () => {
  toast("Masuk terlebih dahulu, lalu buka menu Bantuan untuk menghubungi teknisi.");
});

document.getElementById("pwToggle").addEventListener("click", () => {
  const password = document.getElementById("password");
  const toggle = document.getElementById("pwToggle");
  const show = password.type === "password";
  password.type = show ? "text" : "password";
  toggle.setAttribute("aria-pressed", show ? "true" : "false");
  toggle.setAttribute("aria-label", show ? "Sembunyikan kata sandi" : "Tampilkan kata sandi");
});
