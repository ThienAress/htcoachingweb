import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { z } from "zod";
import * as contracts from "../dist/index.js";

const bearer = [{ bearerAuth: [] }];
const shared = [...bearer, { cookieAuth: [] }];
const sharedWrite = [...bearer, { cookieAuth: [], csrfCookie: [], csrfHeader: [] }];
const schemas = {};
const paths = {};

function content(name) {
  const { $schema, ...definition } = z.toJSONSchema(contracts[name]);
  schemas[name] = definition;
  return { "application/json": { schema: { $ref: "#/components/schemas/" + name } } };
}

function operation(operationId, security, response, request, params) {
  const op = {
    operationId,
    security,
    responses: {
      200: { description: "Thành công", content: content(response) },
      default: { description: "Yêu cầu thất bại", content: content("errorEnvelope") },
    },
  };
  if (request) op.requestBody = { required: true, content: content(request) };
  if (params) {
    op.parameters = Object.entries(z.toJSONSchema(params).properties)
      .map(([name, schema]) => ({ name, in: "path", required: true, schema }));
  }
  return op;
}

paths["/auth/google"] = { post: operation("auth.google", [], "authResponse", "googleLoginRequest") };
paths["/auth/apple"] = { post: operation("auth.apple", [], "authResponse", "appleLoginRequest") };
paths["/auth/identities/apple"] = {
  post: operation("auth.apple.link", bearer, "appleLinkResponse", "appleLinkRequest"),
};
paths["/auth/refresh"] = { post: operation("auth.refresh", [], "authResponse", "refreshRequest") };
paths["/auth/logout"] = { post: operation("auth.logout", bearer, "logoutResponse") };
paths["/auth/sessions"] = {
  get: operation("auth.sessions.list", shared, "sessionsResponse"),
  delete: operation("auth.sessions.revoke_others", sharedWrite, "revokeOthersResponse"),
};
paths["/auth/sessions/{id}"] = {
  delete: operation("auth.sessions.revoke", sharedWrite, "revokeSessionResponse", null, contracts.sessionParams),
};
paths["/me"] = { get: operation("me.read", shared, "meResponse") };

const api = {
  openapi: "3.1.0",
  info: { title: "HT Coaching", version: "1.0.0", description: "Các thao tác v1 không nhận tham số query." },
  servers: [{ url: "/api/v1" }],
  paths,
  components: {
    securitySchemes: {
      bearerAuth: { type: "http", scheme: "bearer", bearerFormat: "JWT" },
      cookieAuth: { type: "apiKey", in: "cookie", name: "accessToken" },
      csrfCookie: { type: "apiKey", in: "cookie", name: "csrfToken" },
      csrfHeader: { type: "apiKey", in: "header", name: "x-csrf-token" },
    },
    schemas,
  },
};

// Giữ mỗi thao tác và schema trên một dòng để diff chỉ chạm phần có thay đổi.
function format(value, depth = 0) {
  if (!value || typeof value !== "object" || Array.isArray(value) || depth >= 3) return JSON.stringify(value);
  const indent = "  ".repeat(depth);
  const lines = Object.entries(value).map(([key, item]) =>
    indent + "  " + JSON.stringify(key) + ": " + format(item, depth + 1));
  return "{\n" + lines.join(",\n") + "\n" + indent + "}";
}

const directory = new URL("../openapi/", import.meta.url);
const output = new URL("v1.json", directory);
const rendered = format(api) + "\n";
if (process.argv.includes("--check")) {
  if (readFileSync(output, "utf8").replaceAll("\r\n", "\n") !== rendered) {
    console.error("openapi/v1.json đã cũ. Hãy chạy npm run openapi trong packages/contracts.");
    process.exitCode = 1;
  }
} else {
  mkdirSync(directory, { recursive: true });
  writeFileSync(output, rendered);
}
