import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const rulesPath = path.resolve(process.cwd(), "firestore.rules");
const draftRulesPath = path.resolve(process.cwd(), "DRAFT_firestore.rules");

function readActiveRules(): string {
  const target = fs.existsSync(rulesPath) ? rulesPath : draftRulesPath;
  return fs.readFileSync(target, "utf8");
}

test("Firestore rules enforce global default-deny catch-all and rules_version 2", () => {
  const rules = readActiveRules();
  assert.match(rules, /rules_version\s*=\s*'2';/);
  assert.match(rules, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
});

test("Firestore rules enforce Split-Collection PII isolation and disable list scraping", () => {
  const rules = readActiveRules();
  assert.match(rules, /match \/users\/\{userId\}\/public\/profile/);
  assert.match(rules, /match \/users\/\{userId\}\/private\/account/);
  const listDenies = rules.match(/allow list:\s*if false;/g) ?? [];
  assert.equal(listDenies.length, 2, "Both user collections must deny list queries");
});

test("Firestore rules enforce Dirty Dozen validation guards (UID, email_verified, timestamps, bounds, safe URL)", () => {
  const rules = readActiveRules();
  assert.match(rules, /request\.auth\.token\.email_verified == true/);
  assert.match(rules, /isValidId\(userId\)/);
  assert.match(rules, /data\.keys\(\)\.hasAll\(/);
  assert.match(rules, /data\.keys\(\)\.hasOnly\(/);
  assert.match(rules, /incoming\(\)\.uid == existing\(\)\.uid/);
  assert.match(rules, /incoming\(\)\.createdAt == existing\(\)\.createdAt/);
  assert.match(rules, /incoming\(\)\.createdAt == request\.time/);
  assert.match(rules, /incoming\(\)\.updatedAt == request\.time/);
  assert.match(rules, /affectedKeys\(\)\.hasOnly\(/);
  assert.match(rules, /isSafeOptionalUrl\(data\.avatar_url\)/);
  assert.match(rules, /isBoundedStringList\(data\.interests,\s*12\)/);
  assert.match(rules, /isBoundedStringList\(data\.participation_pathways,\s*8\)/);
});
