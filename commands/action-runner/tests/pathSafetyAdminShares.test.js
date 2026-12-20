"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const os = require("node:os");
const { findProtectedPathIssue, toAlternateForms } = require("../pathSafety");

const isWindows = process.platform === "win32";
const HOST = "sf-test-host.invalid";

function missing() {
  throw Object.assign(new Error("ENOENT: no such file or directory"), { code: "ENOENT" });
}

// Every path counts as missing, so no lstat/realpath reaches the network for the made-up host.
const NO_FILE_SYSTEM = { lstatSync: missing, realpathSync: missing };
const OPTIONS = {
  homeDir: "C:\\Users\\alice",
  env: { SystemRoot: "C:\\Windows", ProgramFiles: "C:\\Program Files", ProgramData: "C:\\ProgramData" },
  platform: "win32",
  fileSystem: NO_FILE_SYSTEM,
};

function check(rawPath) {
  return findProtectedPathIssue(rawPath, OPTIONS);
}

test("toAlternateForms maps admin shares and device paths to their drive form", () => {
  assert.deepEqual(toAlternateForms(`\\\\${HOST}\\C$\\Users\\me`), ["C:\\Users\\me"]);
  assert.deepEqual(toAlternateForms(`//${HOST}/c$/Windows`), ["C:\\Windows"]);
  assert.deepEqual(toAlternateForms(`\\\\${HOST}\\D$`), ["D:\\"]);
  assert.deepEqual(toAlternateForms("\\\\?\\C:\\Windows"), ["C:\\Windows"]);
  assert.deepEqual(toAlternateForms("\\\\.\\c:"), ["C:\\"]);
});

test("toAlternateForms maps \\\\?\\UNC\\ and \\\\.\\UNC\\ paths to the plain share form", () => {
  assert.deepEqual(toAlternateForms(`\\\\?\\UNC\\${HOST}\\share`), [`\\\\${HOST}\\share`]);
  assert.deepEqual(toAlternateForms(`\\\\.\\UNC\\${HOST}\\share\\`), [`\\\\${HOST}\\share\\`]);
  assert.deepEqual(toAlternateForms(`//?/UNC/${HOST}/share/sub`), [`\\\\${HOST}\\share/sub`]);
  assert.deepEqual(toAlternateForms(`\\\\?\\UNC\\${HOST}\\C$\\Windows`), [`\\\\${HOST}\\C$\\Windows`, "C:\\Windows"]);
});

test("toAlternateForms leaves plain paths and shares alone", () => {
  assert.deepEqual(toAlternateForms("C:\\Users\\me"), []);
  assert.deepEqual(toAlternateForms(`\\\\${HOST}\\share\\x`), []);
  assert.deepEqual(toAlternateForms(`\\\\${HOST}\\C$share\\x`), []);
});

test("admin shares count as their drive: home folder and its parents", { skip: !isWindows }, () => {
  assert.match(check(`\\\\${HOST}\\C$\\Users\\alice`), /home folder/);
  assert.match(check(`\\\\${HOST}\\c$\\users\\ALICE\\`), /home folder/);
  assert.match(check(`\\\\${HOST}\\C$\\Users`), /home folder/);
  assert.match(check(`//${HOST}/c$/Users/alice`), /home folder/);
});

test("admin shares count as their drive: system folders", { skip: !isWindows }, () => {
  assert.match(check(`\\\\${HOST}\\C$\\Windows`), /system folder/);
  assert.match(check(`\\\\${HOST}\\c$\\Program Files`), /system folder/);
  assert.match(check(`//${HOST}/C$/ProgramData`), /system folder/);
});

test("\\\\?\\UNC\\ and \\\\.\\UNC\\ admin share forms are refused", { skip: !isWindows }, () => {
  assert.match(check(`\\\\?\\UNC\\${HOST}\\C$\\Program Files`), /system folder/);
  assert.match(check(`//?/UNC/${HOST}/c$/Windows`), /system folder/);
  assert.match(check(`\\\\.\\UNC\\${HOST}\\C$\\Users\\alice`), /home folder/);
  assert.match(check(`\\\\?\\UNC\\${HOST}\\C$`), /drive or share root/);
});

test("\\\\?\\UNC\\ and \\\\.\\UNC\\ share roots are refused", { skip: !isWindows }, () => {
  assert.match(check(`\\\\?\\UNC\\${HOST}\\share`), /drive or share root/);
  assert.match(check(`\\\\?\\UNC\\${HOST}\\share\\`), /drive or share root/);
  assert.match(check(`\\\\.\\UNC\\${HOST}\\share`), /drive or share root/);
  assert.match(check(`//?/UNC/${HOST}/share/`), /drive or share root/);
  assert.match(check(`//./UNC/${HOST}/share`), /drive or share root/);
});

test("folders inside a \\\\?\\UNC\\ share stay allowed", { skip: !isWindows }, () => {
  assert.equal(check(`\\\\?\\UNC\\${HOST}\\share\\sub`), null);
  assert.equal(check(`//./UNC/${HOST}/share/sub/x`), null);
});

test("device drive paths count as their drive", { skip: !isWindows }, () => {
  assert.match(check("\\\\?\\C:\\Windows"), /system folder/);
  assert.match(check("\\\\.\\c:\\Users\\alice"), /home folder/);
});

test("folders inside protected folders stay allowed through admin shares", { skip: !isWindows }, () => {
  assert.equal(check(`\\\\${HOST}\\C$\\Users\\alice\\proj\\tmp`), null);
  assert.equal(check(`\\\\?\\UNC\\${HOST}\\C$\\Windows\\Temp\\x`), null);
  assert.equal(check(`//${HOST}/c$/Program Files/app/cache`), null);
});

test("other drives' admin shares only protect their root", { skip: !isWindows }, () => {
  assert.match(check(`\\\\${HOST}\\D$`), /drive or share root/);
  assert.equal(check(`\\\\${HOST}\\D$\\Windows`), null);
});

test("non-admin shares are unaffected", { skip: !isWindows }, () => {
  assert.equal(check(`\\\\${HOST}\\share\\x`), null);
  assert.equal(check(`\\\\${HOST}\\share\\Windows`), null);
  assert.equal(check(`\\\\${HOST}\\C$share\\Users\\alice`), null);
  assert.match(check(`\\\\${HOST}\\share`), /drive or share root/);
});

// Real file system on purpose: the match comes from the string mapping (\\localhost\C$\... ->
// C:\...), so it holds whether or not admin shares are enabled on this machine.
test("the real home folder is refused through \\\\localhost\\C$", { skip: !isWindows }, () => {
  const home = os.homedir();
  const drive = home[0];
  const adminSharePath = `\\\\localhost\\${drive}$${home.slice(2)}`;

  assert.match(findProtectedPathIssue(adminSharePath), /home folder/);
  assert.equal(findProtectedPathIssue(`${adminSharePath}\\sf-not-a-real-folder`), null);
});
