import { createMiddleware } from "@tanstack/react-start";

import { api, getStoredToken, isJwtExpired, refreshAccessToken } from "./api";

async function currentStaffToken() {
  const value = getStoredToken();
  return value && isJwtExpired(value) ? refreshAccessToken("staff") : value;
}

/**
 * Client half: forwards the JWT held in the browser to the app's server
 * functions, which relay it to the Express API.
 */
export const attachApiAuth = createMiddleware({ type: "function" }).client(async ({ next }) => {
  const token = await currentStaffToken();
  return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
});

export type ApiContext = {
  token: string;
  /* eslint-disable-next-line @typescript-eslint/no-explicit-any */
  api: {
    get: <T = any>(path: string) => Promise<T>;
    post: <T = any>(path: string, body?: unknown) => Promise<T>;
    patch: <T = any>(path: string, body?: unknown) => Promise<T>;
    del: <T = any>(path: string) => Promise<T>;
  };
};

/**
 * Middleware that runs on both client and server:
 * - On the client: attaches the Bearer token from memory to the server function request headers.
 * - On the server: extracts the Bearer token, validates it, and provides an authenticated API client.
 */
export const requireApiAuth = createMiddleware({ type: "function" })
  .client(async ({ next }) => {
    const token = await currentStaffToken();
    return next({ headers: token ? { Authorization: `Bearer ${token}` } : {} });
  })
  .server(async ({ next }) => {
    const { getRequest } = await import("@tanstack/react-start/server");
    const request = getRequest();
    const header = request?.headers?.get("authorization") ?? "";
    const token = header.toLowerCase().startsWith("bearer ") ? header.slice(7) : "";

    if (!token) {
      throw new Response("Unauthorized", { status: 401 });
    }

    const context: ApiContext = {
      token,
      api: {
        get: (path) => api.get(path, token),
        post: (path, body) => api.post(path, body, token),
        patch: (path, body) => api.patch(path, body, token),
        del: (path) => api.del(path, token),
      },
    };

    return next({ context });
  });
