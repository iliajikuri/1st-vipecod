import { supabase } from "./supabase.js";

const $ = (id) => document.getElementById(id);
let mode = "login";

function setMode(next) {
  mode = next;
  $("loginTab").classList.toggle("active", mode === "login");
  $("signupTab").classList.toggle("active", mode === "signup");
  $("confirmField").hidden = mode !== "signup";
  $("confirmPassword").required = mode === "signup";
  $("submitButton").textContent = mode === "login" ? "Войти" : "Создать аккаунт";
  $("password").autocomplete = mode === "login" ? "current-password" : "new-password";
  $("status").textContent = "";
}

async function showSession() {
  const { data: { session } } = await supabase.auth.getSession();
  if (session?.user) {
    $("authPanel").hidden = true;
    $("signedPanel").hidden = false;
    $("signedEmail").textContent = session.user.email || "Аккаунт активен";
  }
}

$("loginTab").addEventListener("click", () => setMode("login"));
$("signupTab").addEventListener("click", () => setMode("signup"));

$("authForm").addEventListener("submit", async (event) => {
  event.preventDefault();
  const email = $("email").value.trim();
  const password = $("password").value;
  const button = $("submitButton");
  if (mode === "signup" && password !== $("confirmPassword").value) {
    $("status").textContent = "Пароли не совпадают.";
    return;
  }
  button.disabled = true;
  $("status").textContent = mode === "login" ? "Выполняю вход…" : "Создаю аккаунт…";
  try {
    if (mode === "signup") {
      const { data, error } = await supabase.auth.signUp({\n        email,\n        password,\n        options: {\n          emailRedirectTo: "https://iliajikuri.github.io/1st-vipecod/auth.html"\n        }\n      });
      if (error) throw error;
      if (data.session) {
        $("status").textContent = "Аккаунт создан. Перехожу к портфелю…";
        window.location.href = "./portfolio.html";
      } else {
        $("status").textContent = "Аккаунт создан. Если подтверждение email включено в Supabase, проверь почту и подтверди адрес.";
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      window.location.href = "./portfolio.html";
    }
  } catch (error) {
    $("status").textContent = error?.message || "Не удалось выполнить операцию.";
  } finally {
    button.disabled = false;
  }
});

$("logoutButton").addEventListener("click", async () => {
  const { error } = await supabase.auth.signOut();
  if (error) $("status").textContent = error.message;
  else window.location.reload();
});

await showSession();
