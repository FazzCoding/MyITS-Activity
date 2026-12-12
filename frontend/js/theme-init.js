(function () {
  try {
    var savedTheme = localStorage.getItem("sinergi_theme");
    if (savedTheme === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
  } catch (e) {
    // Ignore storage access errors in restricted browsing modes.
  }
})();
