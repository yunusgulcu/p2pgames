import { expect, test } from "./test";
import { KEPT, NET, enter, room, settings } from "./seats";

// This player's key taken to another device (YourGames.jsx, KeyQr.jsx). The
// site's answer is the test's: no server of its keeps players here.
const SHOW = /^(Show QR|QR göster)$/;
const SCAN = /^(Scan QR|QR okut)$/;
const USE = /^(Use|Kullan)$/;
const who = (page) =>
  page.evaluate(() => ({
    id: JSON.parse(localStorage.getItem("user")).state.currentUser.id,
    name: JSON.parse(localStorage.getItem("user")).state.currentUser.name,
    secret: localStorage.getItem("secret"),
  }));
const answers = (page) =>
  page.route("**/api/sync", (route) =>
    route.fulfill({ json: { name: "Ayşe" } }),
  );

// Ayşe's code, on her page, as a picture's address
async function shown(browser, info) {
  const ayse = await enter(browser, info, room("key"), "tictactoe", "Ayşe");
  await settings(ayse);
  await ayse.getByRole("button", { name: KEPT }).click();
  await ayse.getByRole("button", { name: SHOW }).click();
  const code = ayse.locator(".key-qr svg");
  await code.scrollIntoViewIfNeeded();
  const box = await code.boundingBox();
  const { width, height } = info.project.use.viewport;
  // whole on the screen, for a camera to have all of it
  expect(box.width).toBeGreaterThan(150);
  expect(box.x >= 0 && box.x + box.width <= width).toBe(true);
  expect(box.y >= 0 && box.y + box.height <= height).toBe(true);
  const png = (await ayse.screenshot({ clip: box })).toString("base64");
  return { ayse, picture: `data:image/png;base64,${png}` };
}

test("a key shown as a QR code is read by another device's camera @sizes", async ({
  browser,
}, info) => {
  const { ayse, picture } = await shown(browser, info);
  const phone = await enter(browser, info, room("key"), "tictactoe", "Bora");
  await answers(phone);
  // its camera sees the code, small and off the middle on a grey table
  await phone.evaluate((picture) => {
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement("canvas");
      Object.assign(canvas, { width: 1280, height: 720 });
      const code = Object.assign(new Image(), { src: picture });
      await code.decode();
      const pen = canvas.getContext("2d");
      setInterval(() => {
        pen.fillStyle = "#777";
        pen.fillRect(0, 0, 1280, 720);
        pen.fillStyle = "#fff";
        pen.fillRect(480, 130, 440, 440);
        pen.drawImage(code, 500, 150, 400, 400);
      }, 50);
      window.camera = canvas.captureStream();
      return window.camera;
    };
  }, picture);
  await settings(phone);
  await phone.getByRole("button", { name: KEPT }).click();
  const before = await who(phone);
  const her = await who(ayse);
  expect(before.id).not.toBe(her.id);
  await phone.getByRole("button", { name: SCAN }).click();
  // what it does here is said first, and nothing's done till it's said yes to
  const ask = phone.locator(".key-ask");
  await expect(ask).toContainText(/may be lost|silinebilir/, NET);
  expect(await who(phone)).toEqual(before);
  await ask.getByRole("button", { name: USE }).click();
  await expect.poll(() => who(phone).catch(() => null), NET).toEqual(her);
});

test("a key's link asks first, and is out of the address at once", async ({
  browser,
}, info) => {
  const { ayse } = await shown(browser, info);
  const her = await who(ayse);
  const phone = await enter(browser, info, room("key"), "tictactoe", "Bora");
  await answers(phone);
  const his = await who(phone);
  const open = async () => {
    await phone.goto("about:blank");
    await phone.goto(`/#key=${her.id}.${her.secret}`);
    await expect(phone.locator(".key-ask")).toBeVisible(NET);
    expect(phone.url()).not.toContain(her.secret);
  };
  await open();
  await phone.locator(".key-ask button").first().click();
  await expect(phone.locator(".key-ask")).toHaveCount(0);
  expect((await who(phone)).id).toBe(his.id);
  await open();
  await phone.locator(".key-ask").getByRole("button", { name: USE }).click();
  await expect.poll(() => who(phone).catch(() => null), NET).toEqual(her);
});
