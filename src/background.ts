// the only thing it does: download the stylesheets and images that a page can use but not read
const TYPES = { css: "text/css", image: "image/" };
const MAX_IMAGE = 3_000_000;

export async function download({ type, url }: { type?: unknown; url?: unknown }): Promise<string | null> {
  if ((type !== "css" && type !== "image") || typeof url !== "string" || !/^https?:\/\//.test(url)) return null;
  const response = await fetch(url, { credentials: "omit", cache: "force-cache", signal: AbortSignal.timeout(5_000) });
  const mime = response.headers.get("content-type") ?? "";
  if (!response.ok || !mime.startsWith(TYPES[type])) return null;
  if (type === "css") return response.text();
  const bytes = new Uint8Array(await response.arrayBuffer());
  return bytes.length > MAX_IMAGE ? null : `data:${mime};base64,${bytes.toBase64()}`;
}

chrome.runtime.onMessage.addListener((message, _sender, reply) => {
  download(message ?? {}).then(reply, () => reply(null));
  return true;
});
