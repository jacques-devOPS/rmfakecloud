// Screen Share: the tablet's screen fits the page whole, so the page never scrolls for it,
// at every size, also turned a quarter. A stand-in plays the tablet: the server's Screen
// Share replies are answered by the test, and the browser's WebRTC connection is replaced
// by one that sends the tablet's opening message (its screen size), as the tablet does.
const { test, expect } = require("@playwright/test");

const { login, perTest } = require("./helpers");

perTest();

const TABLET = { width: 1620, height: 2160 }; // Paper Pro screen, portrait

const SIZES = [
  { width: 396, height: 532 },
  { width: 593, height: 312 },
  { width: 586, height: 685 },
  { width: 777, height: 494 },
  { width: 1300, height: 800 },
  { width: 1900, height: 1000 },
];

async function standInTablet(page) {
  await page.addInitScript(({ width, height }) => {
    class FakeChannel {
      constructor() {
        this.readyState = "open";
        this.binaryType = "arraybuffer";
      }
      send() {}
      set onmessage(fn) {
        this._onmessage = fn;
        // the tablet's opening message: type 104, then width and height (big-endian)
        const buf = new ArrayBuffer(7);
        const v = new DataView(buf);
        v.setUint8(0, 104);
        v.setUint16(3, width, false);
        v.setUint16(5, height, false);
        setTimeout(() => fn({ data: buf }), 0);
      }
      get onmessage() {
        return this._onmessage;
      }
    }
    class FakePeer {
      constructor() {
        this.iceGatheringState = "complete";
        this.localDescription = null;
      }
      async setRemoteDescription() {
        setTimeout(() => this.ondatachannel && this.ondatachannel({ channel: new FakeChannel() }), 0);
      }
      async addIceCandidate() {}
      async createAnswer() {
        return { type: "answer", sdp: "stand-in" };
      }
      async setLocalDescription(d) {
        this.localDescription = d;
      }
      addEventListener() {}
      removeEventListener() {}
      getStats() {
        return Promise.resolve(new Map());
      }
      close() {}
    }
    window.RTCPeerConnection = FakePeer;
    window.RTCSessionDescription = function (d) { return d; };
    window.RTCIceCandidate = function (c) { return c; };
  }, TABLET);
  await page.route("**/ui/api/screenshare/room", (r) => r.fulfill({ status: 200, body: "{}" }));
  await page.route("**/ui/api/screenshare/offer", (r) => r.fulfill({
    status: 200,
    contentType: "application/json",
    body: JSON.stringify({ roomId: "stand-in", messages: [{ clientId: "tablet", payload: { type: "offer", sdp: "stand-in" } }] }),
  }));
  await page.route("**/ui/api/screenshare/room/*/answer", (r) => r.fulfill({ status: 200, body: "{}" }));
}

const isPhone = (info) => info.project.name.startsWith("phone_");

test("the tablet's screen fits the page whole, upright and turned, at every size", async ({ page }, info) => {
  test.setTimeout(90000);
  await standInTablet(page);
  await login(page);
  await page.goto("/screenshare");
  const canvas = page.locator("canvas");
  await expect(page.getByRole("button", { name: "Disconnect" })).toBeVisible({ timeout: 10000 });

  for (const size of isPhone(info) ? [null] : SIZES) {
    if (size) await page.setViewportSize(size);
    const at = JSON.stringify(page.viewportSize());
    for (const turn of [0, 1]) {
      // the page area does not scroll; the picture and its buttons are in the window
      const area = page.getByTestId("page");
      await expect.poll(() => area.evaluate((el) => el.scrollHeight <= el.clientHeight), { message: `no scroll at ${at}, turn ${turn}` }).toBe(true);
      const b = await canvas.boundingBox(); // after the turn, as drawn
      const win = page.viewportSize();
      expect(b.y, at).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height, at).toBeLessThanOrEqual(win.height + 1);
      expect(b.x, at).toBeGreaterThanOrEqual(-1);
      expect(b.x + b.width, at).toBeLessThanOrEqual(win.width + 1);
      await expect(page.getByRole("button", { name: "Disconnect" })).toBeInViewport({ ratio: 1 });
      // the tablet's shape is kept (turned: width and height swap)
      const ratio = turn ? TABLET.height / TABLET.width : TABLET.width / TABLET.height;
      expect(Math.abs(b.width / b.height - ratio), at).toBeLessThan(0.02);
      // whole, inside its box on all four sides (the box clips what sticks out), and using
      // the room: it touches the box on one side at least
      const box = await page.locator("canvas").evaluate((el) => el.parentElement.getBoundingClientRect().toJSON());
      expect(b.x, at).toBeGreaterThanOrEqual(box.x - 1);
      expect(b.y, at).toBeGreaterThanOrEqual(box.y - 1);
      expect(b.x + b.width, at).toBeLessThanOrEqual(box.x + box.width + 1);
      expect(b.y + b.height, at).toBeLessThanOrEqual(box.y + box.height + 1);
      expect(Math.min(box.width - b.width, box.height - b.height), at).toBeLessThan(2);

      await page.getByTitle(turn ? "Rotate left" : "Rotate right").click();
      await canvas.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    }
  }
});
