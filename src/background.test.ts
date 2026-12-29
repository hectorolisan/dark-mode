import { beforeAll, beforeEach, expect, it, vi } from "vitest";

type Listener = (message: unknown, sender: unknown, reply: (value: unknown) => void) => boolean;
let listener: Listener;
const fetchMock = vi.fn();

beforeAll(async () => {
  vi.stubGlobal("chrome", { runtime: { onMessage: { addListener: (added: Listener) => (listener = added) } } });
  vi.stubGlobal("fetch", fetchMock);
  await import("./background");
});
beforeEach(() => {
  fetchMock.mockReset();
});

const ask = (message: unknown) => new Promise((resolve) => listener(message, {}, resolve));
const answer = (type: string, body = "a{}", status = 200) =>
  fetchMock.mockResolvedValue(new Response(body, { status, headers: { "content-type": type } }));

it("downloads a stylesheet without the cookies of the user", async () => {
  answer("text/css; charset=utf-8");
  expect(await ask({ type: "css", url: "https://cdn.test/a.css" })).toBe("a{}");
  expect(fetchMock.mock.calls[0]![1]).toMatchObject({ credentials: "omit" });
});

it.each([
  undefined,
  { type: "html", url: "https://a.test/" },
  { type: "css", url: "file:///C:/a.css" },
  { type: "css", url: "chrome://settings" },
  { type: "css", url: 1 },
])("refuses %o", async (message) => {
  expect(await ask(message)).toBeNull();
  expect(fetchMock).not.toHaveBeenCalled();
});

it("returns nothing for another kind of file, an error or a huge image", async () => {
  answer("text/html");
  expect(await ask({ type: "css", url: "https://a.test/a.css" })).toBeNull();
  answer("text/css", "a{}", 404);
  expect(await ask({ type: "css", url: "https://a.test/a.css" })).toBeNull();
  answer("image/png", "x".repeat(3_000_001));
  expect(await ask({ type: "image", url: "https://a.test/a.png" })).toBeNull();
});

it("returns nothing without a connection", async () => {
  fetchMock.mockImplementation(async () => {
    throw new TypeError("Failed to fetch");
  });
  expect(await ask({ type: "css", url: "https://a.test/a.css" })).toBeNull();
});
