// Word tiles' Turkish words, made afresh from Vikisözlük's latest dump
// (80 MB): bun run words [a dump already here]. It writes assets/tr.txt and
// prints the letters' counts and values for letters.js, Turkish and mixed.
// A word counts when its page has a Turkish entry for it, not only as
// another word's form (EVLER) or a wrong spelling of one (DİNAZOR).
import { spawn } from "node:child_process";
import { readFileSync, writeFileSync } from "node:fs";
import { createInterface } from "node:readline";

const DUMP =
  "https://dumps.wikimedia.org/trwiktionary/latest/trwiktionary-latest-pages-articles.xml.bz2";
const ASSETS = new URL("../src/Components/WordTiles/assets/", import.meta.url);

const WORD = /^[abcçdefgğhıijklmnoöprsştuüvyz]{2,13}$/;
const plain = (s) =>
  s.replaceAll("â", "a").replaceAll("î", "i").replaceAll("û", "u");
const text = (s) =>
  s
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&amp;", "&");

// the line a Turkish entry opens with: {{tr-ad}}, {{başlık başı|tr|ünlem}}
const ENTRY =
  /\{\{\s*tr-(ad|ad-1|isim|ön\s*ad|eylem|belirteç|bağlaç|ünlem|deyim)\s*[|}]/;
const HEAD = /\{\{\s*başlık başı\s*\|(?:[^|}]*=[^|}]*\|)*tr\|([^|}]*)/;
// or no word of its own: a form, a wrong spelling, a name…
const NOT_ENTRY = /çekim|çekil|yanlış|kısaltma|özel| ek$/;
// a page with no such line goes by its Türkçe section's first sense,
// numbered (#), or a bare line
const TURKISH = /^==\s*(\{\{)?\s*Türkçe\s*(\}\})?\s*==/;
const NOT_SENSE =
  /\{\{\s*(tr-|çoğul ad|yanlış yazım|kısaltma|köken|k\||[^|}]*hâl\s*\|)|dil=(?!tr\b)/;

function counts(lines) {
  const heads = lines.map((l) => l.match(HEAD)?.[1].trim()).filter(Boolean);
  if (lines.some((l) => ENTRY.test(l)) || heads.some((h) => !NOT_ENTRY.test(h)))
    return true;
  const from = lines.findIndex((l) => TURKISH.test(l));
  if (from < 0 || heads.length || lines.some((l) => l.includes("{{tr-çekim")))
    return false;
  const rest = lines.slice(from + 1);
  const to = rest.findIndex((l) => /^==[^=]/.test(l));
  const section = rest.slice(0, to < 0 ? undefined : to);
  const sense =
    section.find((l) => /^#\s*[^#*:\s]/.test(l)) ??
    section.find((l) => /^\s*\p{L}/u.test(l));
  return !!sense && !NOT_SENSE.test(sense);
}

const local = process.argv[2];
const zipped = local
  ? spawn("cat", [local])
  : spawn("curl", ["-fsSL", DUMP], { stdio: ["ignore", "pipe", "inherit"] });
const dump = spawn("bunzip2", ["-c"], { stdio: ["pipe", "pipe", "inherit"] });
zipped.stdout.pipe(dump.stdin);

const words = new Set();
let title;
let page = null;
for await (const line of createInterface({ input: dump.stdout })) {
  const named = line.match(/<title>(.*)<\/title>/);
  if (named) title = plain(text(named[1]));
  const opens = line.match(/<text[^>]*>(.*)/);
  if (opens && WORD.test(title)) page = [];
  if (!page) continue;
  page.push(text(opens ? opens[1] : line).replace("</text>", ""));
  if (!line.includes("</text>")) continue;
  if (counts(page)) words.add(title);
  page = null;
}
// cut off: the list there is stays
if (words.size < 50000) throw new Error(`Only ${words.size} words`);
const turkish = [...words].sort();
writeFileSync(new URL("tr.txt", ASSETS), turkish.join("\n"));
console.log(`${turkish.length} words`);

// how often each letter comes up, in words up to eight letters
function often(list) {
  const letters = list.filter((w) => w.length <= 8).join("");
  const n = {};
  for (const l of letters) n[l] = (n[l] ?? 0) + 1 / letters.length;
  return n;
}
const tr = often(turkish);
const en = often(readFileSync(new URL("en.txt", ASSETS), "utf8").split("\n"));
const mixed = {};
for (const l of new Set([...Object.keys(en), ...Object.keys(tr)]))
  mixed[l] = ((en[l] ?? 0) + (tr[l] ?? 0)) / 2;
for (const [mode, share, tiles] of [
  ["tr", tr, 78],
  ["mixed", mixed, 86],
]) {
  const most = Math.max(...Object.values(share));
  const line = Object.entries(share)
    .sort((a, b) => b[1] - a[1])
    .map(([l, s]) => {
      const worth = Math.round(1 + 2 * Math.log(most / s));
      return `${l}${Math.max(1, Math.round(s * tiles))}/${Math.min(10, worth)}`;
    });
  console.log(`${mode}: ${line.join(" ")}`);
}
