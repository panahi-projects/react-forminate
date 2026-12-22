import { parseRunHash, startRun } from "./harness/run";

// One entry, two worlds. `#/run/...` is the measurement page: only the harness and the one
// implementation under test are loaded. Everything else is the side-by-side UI, loaded lazily so
// none of its code is in the run route's bundle.
const container = document.getElementById("root")!;
const route = parseRunHash(location.hash);

if (route) {
  void startRun(route, container);
} else {
  void import("./app/App").then((m) => m.mountApp(container));
}

window.addEventListener("hashchange", () => {
  // Switching into or out of a run route needs a clean page.
  if (route || parseRunHash(location.hash)) location.reload();
});
