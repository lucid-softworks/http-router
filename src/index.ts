import {
  createHttpContext,
  normalizeHttpMethod,
  type HttpContext,
  type HttpHandler,
} from "@lucid-softworks/http-core";

export type HttpRoute = Readonly<{
  handler: HttpHandler;
  method: string;
  pattern: string;
}>;

export type HttpRouteMatch = Readonly<{
  handler: HttpHandler;
  params: Readonly<Record<string, string>>;
  pattern: string;
}>;

type CompiledRoute = HttpRoute &
  Readonly<{
    keys: readonly string[];
    regexp: RegExp;
  }>;

function escapeRegExp(value: string): string {
  return value.replaceAll(/[.*+?^${}()|[\]\\]/gu, String.raw`\$&`);
}

function compilePattern(
  pattern: string,
): Readonly<{ keys: readonly string[]; regexp: RegExp }> {
  if (!pattern.startsWith("/"))
    throw new TypeError("route pattern must start with /");
  const keys: string[] = [];
  const segments = pattern.split("/").slice(1);
  const source = segments
    .map((segment, index) => {
      if (segment.startsWith(":")) {
        const key = segment.slice(1);
        if (key === "") throw new TypeError("route parameter must have a name");
        keys.push(key);
        return "([^/]+)";
      }
      if (segment.startsWith("*")) {
        const key = segment.slice(1) || "wildcard";
        if (index !== segments.length - 1)
          throw new TypeError("wildcard must be the final segment");
        keys.push(key);
        return "(.*)";
      }
      return escapeRegExp(segment);
    })
    .join("/");
  return { keys, regexp: new RegExp(`^/${source}/?$`, "u") };
}

export class HttpRouter {
  private readonly routes: CompiledRoute[] = [];

  add(method: string, pattern: string, handler: HttpHandler): this {
    const compiled = compilePattern(pattern);
    this.routes.push({
      handler,
      keys: compiled.keys,
      method: normalizeHttpMethod(method),
      pattern,
      regexp: compiled.regexp,
    });
    return this;
  }

  get(pattern: string, handler: HttpHandler): this {
    return this.add("GET", pattern, handler);
  }

  post(pattern: string, handler: HttpHandler): this {
    return this.add("POST", pattern, handler);
  }

  match(method: string, pathname: string): HttpRouteMatch | undefined {
    const normalized = normalizeHttpMethod(method);
    for (const route of this.routes) {
      if (route.method !== normalized && route.method !== "*") continue;
      const matched = route.regexp.exec(pathname);
      if (matched === null) continue;
      const params: Record<string, string> = {};
      route.keys.forEach((key, index) => {
        params[key] = decodeURIComponent(matched[index + 1] as string);
      });
      return { handler: route.handler, params, pattern: route.pattern };
    }
    return undefined;
  }

  allowedMethods(pathname: string): readonly string[] {
    return [
      ...new Set(
        this.routes
          .filter((route) => route.regexp.test(pathname))
          .map((route) => route.method)
          .filter((method) => method !== "*"),
      ),
    ];
  }

  async handle(
    request: Request,
    context: HttpContext = createHttpContext(),
  ): Promise<Response> {
    const pathname = new URL(request.url).pathname;
    const match = this.match(request.method, pathname);
    if (match !== undefined) {
      return match.handler(request, { ...context, params: match.params });
    }
    const allowed = this.allowedMethods(pathname);
    if (allowed.length > 0) {
      return new Response("Method Not Allowed", {
        headers: { allow: allowed.join(", ") },
        status: 405,
      });
    }
    return new Response("Not Found", { status: 404 });
  }
}
