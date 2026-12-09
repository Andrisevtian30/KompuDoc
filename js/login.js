const form = document.getElementById("loginForm");
const submitButton = form.querySelector('[type="submit"]');
const authSwitch = document.getElementById("authSwitch");
const authMessage = document.getElementById("authMessage");
const authCard = document.querySelector(".card");
const emailField = document.getElementById("emailField");
const authPrompt = document.getElementById("authPrompt");
const authToast = document.getElementById("authToast");
let mode = "login";

function setErr(field, msg) {
  document.getElementById(field + "Err").textContent = msg;
  document.getElementById(field).classList.toggle("invalid", Boolean(msg));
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
  emailField.hidden = mode === "login";
  document.getElementById("email").required = mode === "register";
  submitButton.textContent = mode === "login" ? "Masuk" : "Buat akun";
  authPrompt.textContent = mode === "login" ? "Belum punya akun?" : "Sudah punya akun?";
  authSwitch.textContent = mode === "login" ? "Daftar sekarang" : "Masuk";
  document.getElementById("password").autocomplete = mode === "login" ? "current-password" : "new-password";
  authMessage.textContent = "";
  authToast.textContent = "";
  ["email", "username", "password"].forEach((field) => setErr(field, ""));

  authCard.classList.remove("auth-slide-up");
  void authCard.offsetWidth;
  authCard.classList.add("auth-slide-up");
}

authCard.addEventListener("animationend", (event) => {
  if (event.animationName === "auth-slide-up") authCard.classList.remove("auth-slide-up");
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
    const response = await fetch(`http://localhost:3000/api/auth/${mode}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(user),
    });
    const result = await response.json();
    if (!response.ok) {
      if (result.fields) {
        Object.entries(result.fields).forEach(([field, message]) => setErr(field, message));
      }
      throw new Error(result.error || "Permintaan akun gagal.");
    }

    try {
      sessionStorage.setItem("kompudocUser", JSON.stringify(result));
    } catch (error) {
      throw new Error("Akun berhasil diproses, tetapi browser tidak dapat menyimpan sesi. Aktifkan penyimpanan browser lalu coba login.");
    }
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
  authToast.textContent = "Pemulihan kata sandi belum tersedia. Hubungi admin KompuDoc.";
});

document.getElementById("pwToggle").addEventListener("click", () => {
  const password = document.getElementById("password");
  const show = password.type === "password";
  password.type = show ? "text" : "password";
  document.getElementById("pwToggle").textContent = show ? "Tutup" : "Lihat";
});
