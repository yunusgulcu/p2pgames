// What people sent with ⋯ → Send feedback, the newest first, as a page in
// the browser: bun run feedback [how many, 20]. It asks the site's database
// at Cloudflare, so once before: npx wrangler login.
import { execFileSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import process from "node:process";

const many = Number(process.argv[2] ?? 20);
const sql = `SELECT * FROM feedback ORDER BY n DESC LIMIT ${many}`;
const said = execFileSync(
  "npx",
  ["wrangler", "d1", "execute", "p2pgames", "--remote", "--json"].concat(
    "--command",
    sql,
  ),
  { encoding: "utf8", maxBuffer: 1024 ** 3 },
);
const [{ results }] = JSON.parse(said);

// whoever wrote it may have meant it for a page
const safe = (s) =>
  String(s ?? "").replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const page = results.map(
  ({ at, app, who, words, pictures, about }) => `<article>
<h2>${safe(app)}, ${safe(who)} <small>${new Date(at).toLocaleString()}</small></h2>
<p>${safe(words)}</p>
${JSON.parse(pictures)
  .map((src) => `<img src="${safe(src)}">`)
  .join("")}
<details><summary>What went with it</summary><pre>${safe(about)}</pre></details>
</article>`,
);
const file = join(mkdtempSync(join(tmpdir(), "feedback-")), "feedback.html");
writeFileSync(
  file,
  `<!doctype html><meta charset="utf-8"><title>Feedback</title>
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; style-src 'unsafe-inline'">
<style>body{max-width:50rem;margin:2rem auto;font:1rem system-ui}p,pre{white-space:pre-wrap;overflow-wrap:anywhere}img{max-width:100%}</style>
${page.join("") || "<p>Nothing yet.</p>"}`,
);
console.log(file);
if (process.platform === "darwin") execFileSync("open", [file]);
