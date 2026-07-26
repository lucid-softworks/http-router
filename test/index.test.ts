import { createHttpContext } from "@lucid-softworks/http-core";
import { describe, expect, it } from "vitest";

import { HttpRouter } from "../src/index.js";

const emptyHandler = (): Response => new Response();

describe("HTTP router", () => {
  it("validates route patterns", () => {
    const router = new HttpRouter();
    expect(() => router.get("missing-slash", emptyHandler)).toThrow(TypeError);
    expect(() => router.get("/users/:", emptyHandler)).toThrow(TypeError);
    expect(() => router.get("/files/*path/more", emptyHandler)).toThrow(
      TypeError,
    );
  });

  it("matches static, parameterized, wildcard, and catch-all method routes", async () => {
    const router = new HttpRouter()
      .get("/literal.json", () => new Response("literal"))
      .get("/users/:id", (_request, context) => new Response(context.params.id))
      .get(
        "/files/*path",
        (_request, context) => new Response(context.params.path),
      )
      .add("*", "/health", () => new Response("healthy"));

    expect(
      (await router.handle(new Request("https://example.com/literal.json/")))
        .status,
    ).toBe(200);
    expect(
      await (
        await router.handle(new Request("https://example.com/users/a%20b"))
      ).text(),
    ).toBe("a b");
    expect(
      await (
        await router.handle(new Request("https://example.com/files/a/b"))
      ).text(),
    ).toBe("a/b");
    expect(
      await (
        await router.handle(
          new Request("https://example.com/health", { method: "DELETE" }),
          createHttpContext({ requestId: "fixed" }),
        )
      ).text(),
    ).toBe("healthy");
    expect(router.match("GET", "/missing")).toBeUndefined();
  });

  it("returns 405 with unique allowed methods and 404 otherwise", async () => {
    const router = new HttpRouter()
      .get("/items", () => new Response())
      .get("/items", () => new Response())
      .post("/items", () => new Response());
    const method = await router.handle(
      new Request("https://example.com/items", { method: "PATCH" }),
    );
    expect(method.status).toBe(405);
    expect(method.headers.get("allow")).toBe("GET, POST");
    expect(
      (await router.handle(new Request("https://example.com/missing"))).status,
    ).toBe(404);
  });

  it("uses the default wildcard parameter name", async () => {
    const router = new HttpRouter().get("/assets/*", (_request, context) => {
      return new Response(context.params.wildcard);
    });
    expect(
      await (
        await router.handle(new Request("https://example.com/assets/a/b"))
      ).text(),
    ).toBe("a/b");
  });
});
