#!/usr/bin/env node
// Runs every check in order and reports a summary. Unlike `a && b && c`, a
// failing step does not hide the results of later steps. Exit code is non-zero
// if any step failed.
import { spawnSync } from "node:child_process";

const steps = JSON.parse(process.env.QA_STEPS || "null") || [
  ["JS syntax (node --check)", "node scripts/check-syntax.mjs"],
  ["Block schema, renderer and migration (node --test)", "node --test tests/blocks.test.mjs tests/plan-visit.test.mjs"],
  ["HTML validation (html-validate)", "npm run --silent test:html"],
  ["Minified CSS up to date with sources", "node scripts/build-css.mjs --check"],
  ["Local links and assets", "node scripts/check-links.mjs"],
  ["Worker unit tests (node --test)", "node --test tests/worker.test.mjs tests/range.test.mjs"],
  ["Playwright smoke tests", "npx playwright test"],
];

const results = [];
for (const [name, cmd] of steps) {
  console.log(`\n${"=".repeat(70)}\n== ${name}: ${cmd}\n${"=".repeat(70)}`);
  const r = spawnSync(cmd, { shell: true, stdio: "inherit", env: process.env });
  results.push([name, r.status === 0]);
}
console.log(`\n${"=".repeat(70)}\n== Summary\n${"=".repeat(70)}`);
for (const [name, ok] of results) console.log(`${ok ? "PASS" : "FAIL"}  ${name}`);
process.exit(results.every(([, ok]) => ok) ? 0 : 1);
