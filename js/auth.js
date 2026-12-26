import { supabase } from "./supabase.js";

const $ = (id) => document.getElementById(id);
let mode = "login";

function setMode(next, { clearStatus = true } = {}) {
  mode = next;
  $("loginTab").classList.toggle("active", mode === "login");
  $("signupTab").classList.toggle("active", mode === "signup");
  $("confirmField").hidden = mode !== "signup";
  $("confirmPassword").required = mode === "signup";
  $("submitButton").textContent = mode === "login" ? "Войти" : "Создать аккаунт";
  $("password").autocomplete = mode === "login" ? "current-password" : "new-password";
  if (clearStatus) $("status").textContent = "";
}

async function showSession() {
  const { data: { session }, error } = await supabase.auth.getSession();
  if (error) {
    $("status").textContent = "Не удалось проверить сессию. Обнови страницу и попробуй снова.";
    return;
  }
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
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          emailRedirectTo: "https://iliajikuri.github.io/1st-vipecod/auth.html"
        }
      });

      if (error) throw error;

      if (data.session) {
        $("status").textContent = "Аккаунт создан. Перехожу к портфелю…";
        window.location.href = "./portfolio.html";
      } else {
        $("status").textContent = "Запрос на регистрацию принят. Если подтверждение почты включено, проверь входящие и папку «Спам».";
      }
    } else {
      const { error } = await supabase.auth.signInWithPassword({ email, password });

      if (error) {
        const invalidCredentials =
          error.code === "invalid_credentials" ||
          /invalid login credentials/i.test(error.message || "");

        if (invalidCredentials) {
          // Supabase intentionally does not reveal whether the email exists.
          // Move to signup, but do not create an account without a second click.
          $("confirmPassword").value = password;
          setMode("signup", { clearStatus: false });
          $("status").textContent =
            "Не удалось войти. Возможно, аккаунта ещё нет. Открыта регистрация с уже заполненными данными. Если аккаунт существует, вернись ко входу и проверь пароль.";
          return;
        }

        throw error;
      }

      window.location.href = "./portfolio.html";
    }
  } catch (error) {
    $("status").textContent = error?.message || "Не удалось выполнить операцию. Попробуй ещё раз.";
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
