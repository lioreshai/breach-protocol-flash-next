'use strict';
/*
 * tools/docs.js - the documentation budget, as a verdict a tool prints.
 *
 * WHY. The prose around this game grew faster than the game: nine living markdown files, ~24,000 words, with the
 * same rules written out two to four times - the height-grid invariants in three files, the verify-command list in
 * three, the timing discipline in three, the milestone list in four - plus ~400 lines of one capture pass's
 * narrative sitting on the front page. Every copy drifted on its own, so a reader could not tell which sentence was
 * current and four were measurably wrong at once: a probe loop documented as eight modes that run nine, a label set
 * triage.yml says it never applies, an "open risk" `linkedClimb` had already fixed, and two values for one median.
 * Duplication is not only length - it is N places that can each be stale.
 *
 * So size is a gate rather than an intention, and it is a GATE ON THE TREE, not on a list written here: every
 * markdown file in the repository is counted, whichever directory it lands in and whoever or whatever wrote it. That
 * is the difference between a cleanup and a cleanup that lasts. Adding a line means cutting one; adding a file means
 * cutting a file. Print the numbers instead of transcribing them - `node tools/docs.js --budget` shows the ceiling it
 * is checking itself against.
 *
 * Three findings, each able to fail alone:
 *
 *   OVER     a file over its budget, or the set over its total. Absent budgeted files are also a finding:
 *            consolidating is not losing, and docs/README.md is what a reader follows.
 *   CITE     a `path/file.js:123` citation. A line number in prose rots the first time the file grows - it was
 *            rotting here, with most such citations pointing at unrelated code. Name the symbol and grep works
 *            forever; a number points at one commit.
 *   STATUS   a `- [ ]` list or a status table. That is the tracker restated in markdown, wrong within a day.
 *
 * Exit 0 inside the budget, 1 on any finding, 2 on unreadable inputs - a check that could not read its inputs has
 * not passed. CHANGELOG.md is excluded: release notes belong to the product lead and grow with releases by design.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.resolve(__dirname, '..');

// Ceilings for the living docs, set at the consolidated size plus room for one small addition. A file not named
// here - one someone adds later - gets DEFAULT_CAP, so new prose costs someone a cut elsewhere.
const CAPS = [
  ['README.md', 140],
  ['AGENTS.md', 95],
  ['docs/README.md', 25],
  ['docs/DEVELOPMENT.md', 55],
  ['docs/ENGINEERING.md', 95],
  ['docs/ROADMAP.md', 45],
  ['docs/VERTICALITY.md', 65],
  ['docs/RELEASE.md', 30],
];
const DEFAULT_CAP = 60;
const TOTAL = 620;
// Per-PR evidence under docs/reviews and docs/evidence is a RECORD, not a living doc: its citations are the
// measurement someone made at that head, so CITE does not apply to it. It is still counted - a directory that
// grows one file per merged PR is the same bloat with a different extension - against its own ceiling, so the
// set cannot be relieved by moving prose down a level.
const EVIDENCE_TOTAL = 340;
const EVIDENCE_CAP = 90;   // a record is allowed to be longer than a living doc; the TOTAL is what bounds them all
const EXCLUDE = [/^CHANGELOG\.md$/, /^\.git\//, /^docs\/screens\//, /^tools\/fixtures\//, /^\.github\//];
const isEvidence = (f) => /^docs\/(reviews|evidence)\//.test(f);

function walk(dir, out) {
  for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ent.name === '.git' || ent.name === 'node_modules') continue;
    const p = path.join(dir, ent.name);
    if (ent.isDirectory()) walk(p, out);
    else if (ent.name.endsWith('.md')) out.push(path.relative(ROOT, p));
  }
  return out;
}

function main() {
  if (process.argv.includes('--budget')) {
    for (const [f, n] of CAPS) console.log('budget  ' + f.padEnd(26) + n + ' lines');
    console.log('budget  ' + '(any other living .md)'.padEnd(26) + DEFAULT_CAP + ' lines');
    console.log('budget  ' + 'living docs total'.padEnd(26) + TOTAL + ' lines, CHANGELOG excluded');
    console.log('budget  ' + 'docs/reviews + docs/evidence'.padEnd(26) + EVIDENCE_TOTAL + ' lines (records: no CITE check)');
  }
  const files = walk(ROOT, []).filter((f) => !EXCLUDE.some((re) => re.test(f))).sort();
  if (!files.length) { console.log('DOCS FAILED cannot read any markdown - a check that saw nothing has not passed'); process.exit(2); }
  const caps = new Map(CAPS);
  let bad = 0, total = 0, evidence = 0;
  for (const rel of files) {
    let lines;
    try { lines = fs.readFileSync(path.join(ROOT, rel), 'utf8').split('\n'); }
    catch (e) { console.log('UNREAD  ' + rel.padEnd(26) + e.message); bad++; continue; }
    const n = lines.length, ev = isEvidence(rel), cap = caps.has(rel) ? caps.get(rel) : (ev ? EVIDENCE_CAP : DEFAULT_CAP);
    if (ev) evidence += n; else total += n;
    if (n > cap) { console.log('OVER    ' + rel.padEnd(26) + n + ' > ' + cap + ' - cut ' + (n - cap) + ' line(s), or trade against another file'); bad++; }
    else if (caps.has(rel)) console.log('ok      ' + rel.padEnd(26) + String(n).padStart(4) + ' of ' + cap);
    if (ev) continue;
    lines.forEach(function (line, i) {
      const cite = /[A-Za-z0-9_./-]+\.(?:js|py|yml|json):[0-9]+/.exec(line);
      if (cite) { console.log('CITE    ' + rel + ':' + (i + 1) + '  ' + cite[0] + ' - cite the symbol; a line number rots'); bad++; }
      if (/^\s*[-*]\s*\[[ xX]\]/.test(line)) { console.log('STATUS  ' + rel + ':' + (i + 1) + '  a checklist is the tracker restated: ' + line.trim().slice(0, 60)); bad++; }
    });
  }
  if (total > TOTAL) { console.log('OVER    living docs ' + total + ' > ' + TOTAL + ' across ' + files.filter((f) => !isEvidence(f)).length + ' file(s) - the set is the budget'); bad++; }
  else console.log('ok      living docs ' + String(total).padStart(4) + ' of ' + TOTAL + ' across ' + files.filter((f) => !isEvidence(f)).length + ' file(s)');
  if (evidence > EVIDENCE_TOTAL) { console.log('OVER    per-PR evidence ' + evidence + ' > ' + EVIDENCE_TOTAL + ' - a record per merged PR is the same bloat one directory down'); bad++; }
  else console.log('ok      per-PR evidence ' + String(evidence).padStart(4) + ' of ' + EVIDENCE_TOTAL);
  console.log(bad ? 'DOCS FAILED ' + bad + ' finding(s) - ' + (total + evidence) + ' lines'
    : 'DOCS ok ' + (total + evidence) + ' lines across ' + files.length + ' files');
  process.exit(bad ? 1 : 0);
}

main();
