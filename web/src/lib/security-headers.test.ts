import { readFileSync } from "node:fs";
import { resolve } from "node:path";

import { describe, expect, it } from "vitest";

import { CSP, SECURITY_HEADERS, withSecurityHeaders } from "./security-headers";

describe("security headers", () => {
  it("netlify.toml sends the same headers as the server", () => {
    const toml = readFileSync(resolve(__dirname, "../../../netlify.toml"), "utf8");
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) {
      expect(toml).toContain(`${k} = "${v}"`);
    }
  });

  it("blocks framing and plugins, allows Supabase only for data", () => {
    expect(CSP).toContain("frame-ancestors 'none'");
    expect(CSP).toContain("object-src 'none'");
    expect(CSP).toContain("connect-src 'self' https://*.supabase.co wss://*.supabase.co");
  });

  it("adds missing headers but keeps ones a route set itself", async () => {
    const res = withSecurityHeaders(
      new Response("hi", { status: 201, headers: { "X-Frame-Options": "SAMEORIGIN" } }),
    );
    expect(res.status).toBe(201);
    expect(res.headers.get("X-Frame-Options")).toBe("SAMEORIGIN");
    expect(res.headers.get("X-Content-Type-Options")).toBe("nosniff");
    expect(await res.text()).toBe("hi");
  });
});
