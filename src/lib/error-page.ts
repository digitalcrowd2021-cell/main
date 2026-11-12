export function renderErrorPage(options: {
  requestId?: string;
  endpoint?: string;
  details?: string;
  logLine?: string;
  showDetails?: boolean;
} = {}): string {
  const showDetails = options.showDetails === true;
  const diagnostics = showDetails
    ? `<div class="diagnostics">
        <p><strong>Endpoint</strong><span>${escapeHtml(options.endpoint ?? "unknown")}</span></p>
        <p><strong>Request ID</strong><span>${escapeHtml(options.requestId ?? "unknown")}</span></p>
        <p><strong>Last server log</strong><span>${escapeHtml(options.logLine ?? "No server log line captured.")}</span></p>
        <pre>${escapeHtml(options.details ?? "No stack details captured.")}</pre>
      </div>`
    : "";

  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <title>This page didn't load</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      body { font: 15px/1.5 system-ui, -apple-system, sans-serif; background: #fafafa; color: #111; display: grid; place-items: center; min-height: 100vh; margin: 0; padding: 1.5rem; }
      .card { max-width: 56rem; width: 100%; text-align: center; padding: 2rem; }
      h1 { font-size: 1.25rem; margin: 0 0 0.5rem; }
      p { color: #4b5563; margin: 0 0 1.5rem; }
      .actions { display: flex; gap: 0.5rem; justify-content: center; flex-wrap: wrap; }
      a, button { padding: 0.5rem 1rem; border-radius: 0.375rem; font: inherit; cursor: pointer; text-decoration: none; border: 1px solid transparent; }
      .primary { background: #111; color: #fff; }
      .secondary { background: #fff; color: #111; border-color: #d1d5db; }
      .diagnostics { margin: 1.5rem auto 0; text-align: left; border: 1px solid #d1d5db; border-radius: 0.5rem; background: #fff; padding: 1rem; }
      .diagnostics p { display: grid; grid-template-columns: 8rem 1fr; gap: 0.75rem; margin: 0.35rem 0; font-size: 0.85rem; }
      .diagnostics span { word-break: break-word; color: #111827; }
      pre { max-height: 18rem; overflow: auto; white-space: pre-wrap; word-break: break-word; background: #f3f4f6; border-radius: 0.375rem; padding: 0.75rem; font-size: 0.75rem; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>This page didn't load</h1>
      <p>Something went wrong on our end. You can try refreshing or head back home.</p>
      <div class="actions">
        <button class="primary" onclick="location.reload()">Try again</button>
        <a class="secondary" href="/">Go home</a>
      </div>
        ${diagnostics}
    </div>
  </body>
</html>`;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#039;");
}
