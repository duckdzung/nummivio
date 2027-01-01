const test = require("node:test");
const assert = require("node:assert/strict");
const { execFileSync } = require("node:child_process");
const { existsSync, readdirSync, readFileSync } = require("node:fs");
const { basename, dirname, join, sep } = require("node:path");

const root = join(__dirname, "..");
const read = file => readFileSync(join(root, file), "utf8");
const git = (...args) => execFileSync("git", args, { cwd: root, encoding: "utf8" });
const filesUnder = dir => readdirSync(join(root, dir), { recursive: true }).map(name => join(dir, name));
const decisions = join("docs", "decisions");
const skills = join(".agents", "skills");
const testing = join(skills, "local-testing");
const contractClass = "LiveContractIntegrationTest";
const guides = [
  "README.md", "AGENTS.md", "CONTRIBUTING.md", ".github/pull_request_template.md",
  "docs/plans/TEMPLATE.md", ...filesUnder(decisions), ...filesUnder(skills),
].filter(file => file.endsWith(".md"));

function links(file) {
  const targets = [];
  for (const [, href] of read(file).matchAll(/\]\(([^\s)#]+)(?:#[^)]*)?\)/g)) {
    if (!/^[a-z]+:/i.test(href)) targets.push(join(dirname(file), href));
  }
  return targets;
}

test("agent entry points lead to the skills, their references and the PR template", () => {
  const entryPoints = links("AGENTS.md");
  for (const name of ["local-testing", "create-pr"]) {
    const file = join(skills, name, "SKILL.md");
    assert.ok(entryPoints.includes(file), file);
    const header = read(file).match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n/)?.[1] ?? "";
    assert.equal(header.match(/^name: (.+)$/m)?.[1], name, file);
    assert.match(header, /^description: \S.+$/m, file);
    const references = links(file);
    for (const guide of guides.filter(path => path.startsWith(join(skills, name, "references") + sep))) {
      assert.ok(references.includes(guide), `${file} needs a link to ${guide}`);
    }
  }
  assert.ok(links(".agents/skills/create-pr/SKILL.md").includes(join(".github", "pull_request_template.md")));
});

test("local links resolve from each guide's own directory", () => {
  for (const file of guides) {
    for (const target of links(file)) {
      assert.ok(!target.startsWith(".." + sep) && existsSync(join(root, target)), `${file} → ${target}`);
    }
  }
});

test("the decision index lists each record with a unique number", () => {
  const index = links(join(decisions, "README.md"));
  const numbers = new Set();
  for (const file of filesUnder(decisions).filter(path => path.endsWith(".md"))) {
    if (["README.md", "TEMPLATE.md"].includes(basename(file))) continue;
    const number = basename(file).match(/^(\d{3})-.*\.md$/)?.[1];
    assert.ok(number && !numbers.has(number), `Missing or duplicate decision number in ${file}`);
    assert.ok(index.includes(file), `Unlisted decision: ${file}`);
    numbers.add(number);
  }
});

test("documented client commands and focused tests exist in this checkout", () => {
  const { scripts } = JSON.parse(read("mobile/package.json"));
  const classes = new Set(filesUnder("backend/src/test/java").map(file => basename(file, ".java")));
  for (const file of guides) {
    const text = read(file);
    for (const [, script, shorthand] of text.matchAll(/\bnpm (?:run ([\w:-]+)|(start))\b/g)) {
      const name = script ?? shorthand;
      assert.ok(Object.hasOwn(scripts, name), `${file} → missing npm script ${name}`);
    }
    for (const [, names] of text.matchAll(/-Dtest=([\w,]+)/g)) {
      for (const name of names.split(",")) assert.ok(classes.has(name), `${file} → missing ${name}.java`);
    }
    for (const [, path] of text.matchAll(/(?:node --test|bash -n|python3 -B|actionlint) ([\w./-]+)/g)) {
      const target = path.startsWith("tests/") ? join("mobile", path) : path;
      assert.ok(existsSync(join(root, target)), `${file} → missing ${target}`);
    }
  }
});

test("the app gates match CI and the focused contract command enables the live tests", () => {
  const ci = read(".github/workflows/ci.yml");
  const contract = read(`backend/src/test/java/com/nummivio/${contractClass}.java`);
  const property = contract.match(/@EnabledIfSystemProperty\(\s*named\s*=\s*"([^"]+)"/)?.[1];
  assert.ok(property, "Check the live contract activation property");
  const flag = `-D${property}=true`;
  for (const command of ["npm run verify", `mvn -B verify ${flag}`]) {
    assert.ok(ci.includes(`run: ${command}`), command);
    for (const file of ["AGENTS.md", "CONTRIBUTING.md", join(testing, "SKILL.md")]) {
      assert.ok(read(file).includes(command), `${file} → missing ${command}`);
    }
  }
  const focused = read(join(testing, "references", "focused-checks.md"));
  const commands = focused.match(/`mvn [^`]+`/g) ?? [];
  const live = commands.filter(command => command.includes(contractClass));
  assert.ok(live.length > 0, `Missing focused check for ${contractClass}`);
  for (const command of live) assert.ok(command.includes(flag), `${command} would skip ${contractClass}`);
});

test("parallel checkout instructions match the host ports published by development Compose", () => {
  const guide = read(join(testing, "references", "parallel-checkouts.md"));
  const services = read("compose.yaml").split(/^  (?=\S+:$)/m);
  const ports = {};
  for (const service of services) {
    const port = service.match(/ports: \["(?:127\.0\.0\.1:)?(\d+):\d+"\]/);
    if (port) ports[service.split(":")[0]] = port[1];
  }
  assert.ok(Object.keys(ports).length, "Check compose.yaml port syntax");
  const rows = [...guide.matchAll(/^\| ([\w-]+) \| (\d+) \|/gm)];
  assert.deepEqual(Object.fromEntries(rows.map(([, service, port]) => [service, port])), ports);
});

test("Git ignores working files while keeping shared templates visible", () => {
  const local = ["docs/plans/023-test.md", "docs/evidence/023/test.png", "gdb/fix/retry.md"];
  const shared = ["docs/plans/TEMPLATE.md", "docs/decisions/TEMPLATE.md", ".github/pull_request_template.md"];
  const ignored = git("check-ignore", "--no-index", "--", ...local, ...shared);
  assert.deepEqual(ignored.trim().split("\n"), local);
  const tracked = git("ls-files", "--", "docs/plans", "docs/evidence", "gdb");
  assert.deepEqual(tracked.trim().split("\n").filter(path => path && path !== shared[0]), []);
});
