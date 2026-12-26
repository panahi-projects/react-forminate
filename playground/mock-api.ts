import type { Connect, Plugin } from "vite";

// In-process mock backend so the dynamic-options demos run offline.
const COUNTRIES = [
  { code: "DE", name: "Germany" },
  { code: "IR", name: "Iran" },
  { code: "JP", name: "Japan" },
  { code: "US", name: "United States" },
];

const CITIES: Record<string, string[]> = {
  DE: ["Berlin", "Hamburg", "Munich", "Cologne"],
  IR: ["Tehran", "Isfahan", "Shiraz", "Tabriz"],
  JP: ["Tokyo", "Osaka", "Kyoto", "Sapporo"],
  US: ["New York", "Chicago", "Austin", "Seattle"],
};

const PRODUCTS = Array.from({ length: 23 }, (_, i) => ({
  id: i + 1,
  name: `Product #${i + 1}`,
  price: 10 + ((i * 7) % 90),
}));

const TAKEN_USERNAMES = ["admin", "root", "saeed", "forminate"];

// Endpoints of the option-states page that have failed: a request and its
// automatic retry fail, a later one works, and so on.
const flakyRequests: Record<string, number> = {};

const sendJson = (
  res: Parameters<Connect.NextHandleFunction>[1],
  body: unknown
) => {
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
};

const handler: Connect.NextHandleFunction = (req, res, next) => {
  const url = new URL(req.url ?? "/", "http://localhost");
  if (!url.pathname.startsWith("/api/")) return next();

  const respond = (body: unknown) => setTimeout(() => sendJson(res, body), 300);

  if (url.pathname === "/api/empty") return respond([]);
  if (url.pathname === "/api/slow") {
    setTimeout(
      () =>
        sendJson(
          res,
          COUNTRIES.map((c) => ({ value: c.code, label: c.name }))
        ),
      1500
    );
    return;
  }
  if (url.pathname === "/api/flaky") {
    const id = url.searchParams.get("for") ?? "";
    flakyRequests[id] = (flakyRequests[id] ?? 0) + 1;
    if (flakyRequests[id] % 3 === 0) return respond(["One", "Two", "Three"]);
    res.statusCode = 500;
    return respond({ error: "Try again" });
  }

  if (url.pathname === "/api/countries") return respond(COUNTRIES);

  const cities = url.pathname.match(/^\/api\/countries\/([A-Z]{2})\/cities$/);
  if (cities) return respond(CITIES[cities[1]] ?? []);

  if (url.pathname === "/api/products") {
    const page = Math.max(1, Number(url.searchParams.get("page") ?? 1));
    const limit = Math.max(1, Number(url.searchParams.get("limit") ?? 10));
    const start = (page - 1) * limit;
    return respond({
      data: PRODUCTS.slice(start, start + limit),
      meta: { page, limit, total: PRODUCTS.length },
    });
  }

  if (url.pathname === "/api/username-available") {
    const name = (url.searchParams.get("u") ?? "").toLowerCase();
    return respond({ available: !TAKEN_USERNAMES.includes(name) });
  }

  res.statusCode = 404;
  sendJson(res, { error: "Not found" });
};

export const mockApi = (): Plugin => ({
  name: "forminate-playground-mock-api",
  configureServer(server) {
    server.middlewares.use(handler);
  },
  configurePreviewServer(server) {
    server.middlewares.use(handler);
  },
});
