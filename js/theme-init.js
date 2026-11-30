(function () {
  var pref = "system";
  try { pref = localStorage.getItem("lembar:themePref") || "system"; } catch (e) {}
  var dark = pref === "dark" || (pref === "system" && matchMedia("(prefers-color-scheme: dark)").matches);
  document.documentElement.dataset.pref = pref;
  document.documentElement.dataset.theme = dark ? "dark" : "light";
})();
