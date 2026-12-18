(function () {
  try {
    var savedTheme = localStorage.getItem("sinergi_theme");
    if (savedTheme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }

    var allowedAccents = {
      purple: true,
      pink: true,
      orange: true,
      green: true,
      teal: true,
      cyan: true,
    };
    var savedAccent = localStorage.getItem("sinergi_accent");
    if (savedAccent && allowedAccents[savedAccent]) {
      document.documentElement.setAttribute("data-accent", savedAccent);
    } else {
      document.documentElement.removeAttribute("data-accent");
    }
  } catch (e) {
    // Ignore storage access errors in restricted browsing modes.
  }
})();
