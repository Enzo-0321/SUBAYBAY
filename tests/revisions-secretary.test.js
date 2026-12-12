// Both barangay roles share the same read-only account page.
const fs = require("node:fs");
const vm = require("node:vm");
const assert = require("node:assert/strict");
for (const role of ["captain", "secretary"]) {
  const pages = {}, button = {};
  const root = { classList: { toggle() {} }, querySelector: () => button };
  const document = { getElementById: () => root, querySelector: () => null };
  const SB = { page: (key, fn) => { pages[key] = fn; }, esc: String, toast() {} };
  let copied;
  const navigator = { clipboard: { writeText(value) { copied = value; } } };
  vm.runInNewContext(fs.readFileSync("assets/js/pages/staff-account.js", "utf8"), { window: { SB }, document, navigator });
  const html = fs.readFileSync(role + "/account.html", "utf8");
  assert.match(html, /pages\/staff-account\.js/);
  pages[role + ":account"]({ name: "Barangay Staff", barangay: "Poblacion", username: role + "_test", role, status: "active" });
  assert.match(root.innerHTML, /Barangay Staff/);
  assert.match(root.innerHTML, /Poblacion/);
  assert.match(root.innerHTML, role === "captain" ? /Approve barangay reports/ : /Manage Barangay Roster/);
  assert.doesNotMatch(root.innerHTML + html, /Create Account/i);
  button.onclick();
  assert.equal(copied, role + "_test");
  console.log("PASS", role, "account details, permissions and username copy");
}
