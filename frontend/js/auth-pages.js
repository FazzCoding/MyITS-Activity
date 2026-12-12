import { apiRequest, setStoredToken } from "./api.js";
import {
  getCurrentUser,
  getDefaultHomeByRole,
  getSafeNextUrl,
  renderNavbar,
} from "./auth.js";
import { getRoleLabel } from "./config.js";
import { t } from "./i18n.js";
import { showToast } from "./toast.js";

const DEMO_ACCOUNTS = {
  student: { email: "student@sinergi.its.ac.id", password: "StudentITS2026!" },
  organizer: { email: "organizer@sinergi.its.ac.id", password: "OrganizerITS2026!" },
  admin: { email: "admin@sinergi.its.ac.id", password: "AdminITS2026!" },
};

const alertBox = document.getElementById("auth-alert");
const loginForm = document.getElementById("login-form");
const registerForm = document.getElementById("register-form");

function showAlert(type, message) {
  if (!alertBox) {
    return;
  }
  alertBox.className = `alert alert-${type}`;
  alertBox.textContent = message;
}

function hideAlert() {
  if (!alertBox) {
    return;
  }
  alertBox.className = "alert hidden";
  alertBox.textContent = "";
}

function bindDemoQuickFill() {
  const submitBtn = document.getElementById("login-submit-btn");
  document.querySelectorAll("button[data-demo-role]").forEach((btn) => {
    btn.addEventListener("click", () => {
      const role = btn.dataset.demoRole;
      const account = role ? DEMO_ACCOUNTS[role] : null;
      if (!account || !loginForm) {
        return;
      }

      hideAlert();
      loginForm.email.value = account.email;
      loginForm.password.value = account.password;
      showToast({
        message: t("toast.demoFilled", { role: getRoleLabel(role) }),
        type: "info",
      });
      if (submitBtn) {
        submitBtn.focus();
      }
    });
  });
}

function bindLoginForm() {
  const submitBtn = document.getElementById("login-submit-btn");

  loginForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideAlert();

    const email = loginForm.email.value.trim();
    const password = loginForm.password.value;

    if (!email || !password) {
      showAlert("error", t("auth.errRequired"));
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = t("auth.loggingIn");

    try {
      const data = await apiRequest("/api/auth/login", {
        method: "POST",
        skipAuth: true,
        body: { email, password },
      });

      setStoredToken(data.access_token);
      window.location.href = getSafeNextUrl(getDefaultHomeByRole(data.user.role));
    } catch (error) {
      showAlert("error", error.message || t("auth.errLoginFail"));
      submitBtn.disabled = false;
      submitBtn.textContent = t("auth.loginSubmit");
    }
  });
}

function bindRegisterForm() {
  const submitBtn = document.getElementById("register-submit-btn");

  registerForm.addEventListener("submit", async (event) => {
    event.preventDefault();
    hideAlert();

    const name = registerForm.name.value.trim();
    const email = registerForm.email.value.trim();
    const department = registerForm.department.value.trim();
    const password = registerForm.password.value;

    if (name.length < 2) {
      showAlert("error", t("auth.errNameMin"));
      return;
    }

    if (!email || !email.includes("@")) {
      showAlert("error", t("auth.errEmailInvalid"));
      return;
    }

    if (password.length < 6) {
      showAlert("error", t("auth.errPasswordMin"));
      return;
    }

    submitBtn.disabled = true;
    submitBtn.textContent = t("auth.registering");

    try {
      const data = await apiRequest("/api/auth/register", {
        method: "POST",
        skipAuth: true,
        body: {
          name,
          email,
          password,
          department: department || null,
        },
      });

      setStoredToken(data.access_token);
      window.location.href = "index.html";
    } catch (error) {
      showAlert("error", error.message || t("auth.errRegisterFail"));
      submitBtn.disabled = false;
      submitBtn.textContent = t("auth.registerSubmit");
    }
  });
}

async function init() {
  const existingUser = await getCurrentUser();
  if (existingUser) {
    window.location.href = getSafeNextUrl(getDefaultHomeByRole(existingUser.role));
    return;
  }

  renderNavbar(null, "");

  if (loginForm) {
    bindLoginForm();
    bindDemoQuickFill();
  }
  if (registerForm) {
    bindRegisterForm();
  }
}

init();
