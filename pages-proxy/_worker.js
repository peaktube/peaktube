// Serves peaktube.pages.dev (free, no domain needed) by forwarding every request to the Worker.
const ORIGIN = "https://peaktube.claude-bots-relay.workers.dev";

export default {
  async fetch(request) {
    const url = new URL(request.url);
    const res = await fetch(new Request(ORIGIN + url.pathname + url.search, request), { redirect: "manual" });
    const location = res.headers.get("location");
    if (!location?.startsWith(ORIGIN)) return res;
    const headers = new Headers(res.headers);
    headers.set("location", url.origin + location.slice(ORIGIN.length));
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
  },
};
