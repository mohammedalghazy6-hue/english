const baseUrl = "https://itgan-api.mhmdalghazy94.workers.dev";

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      Origin: "https://mohammedalghazy6-hue.github.io",
      "X-Itqan-Client": "1",
      ...(options.headers || {}),
    },
  });
  return { status: response.status, body: await response.text() };
}

const health = await request("/api/health");
if (health.status !== 200) throw new Error(`Health check failed: ${health.status}`);

const protectedRoutes = ["/api/auth/me", "/api/dashboard", "/api/lessons", "/api/grades", "/api/notifications"];
for (const route of protectedRoutes) {
  const result = await request(route);
  if (![401, 403].includes(result.status)) {
    throw new Error(`Protected route ${route} returned ${result.status}`);
  }
}

console.log("Production health: OK");
console.log(`Protected routes checked: ${protectedRoutes.length}`);
