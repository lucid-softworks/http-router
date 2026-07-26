# `@lucid-softworks/http-router`

Registration-order HTTP routing with static, named, and wildcard segments.

```ts
import { HttpRouter } from "@lucid-softworks/http-router";

const router = new HttpRouter().get("/users/:id", (_request, context) =>
  Response.json({ id: context.params.id }),
);
const request = new Request("https://example.com/users/42");
const response = await router.handle(request);
```

Patterns may end in `*name`. Unmatched methods receive `405` and an `Allow`
header; unmatched paths receive `404`.
