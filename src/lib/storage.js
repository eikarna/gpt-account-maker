/**
 * lib/storage.js
 * Save and load accounts from data/accounts.json.
 * LocalDB email in data/email-db.json (never deleted).
 * Thread-safe for concurrent writes using write-lock.
 */

import fs from "fs";
import path from "path";
import { ACCOUNTS_FILE, EMAIL_DB_FILE } from "../config.js";

const FILE_PATH = path.resolve(ACCOUNTS_FILE);
const EMAIL_DB_PATH = path.resolve(EMAIL_DB_FILE);

// Ensure data/ directory exists
const dataDir = path.dirname(FILE_PATH);
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

// ─── Mutex Write-Lock (prevents race conditions during concurrent writes) ────
let _writeLock = Promise.resolve();

// ─── Accounts ─────────────────────────────────────────────────────────────────

export function loadAccounts() {
  if (!fs.existsSync(FILE_PATH)) return [];
  try {
    return JSON.parse(fs.readFileSync(FILE_PATH, "utf-8"));
  } catch {
    return [];
  }
}

export function saveAccount(account) {
  _writeLock = _writeLock.then(() => {
    const accounts = loadAccounts();
    accounts.push({ ...account, createdAt: new Date().toISOString() });
    fs.writeFileSync(FILE_PATH, JSON.stringify(accounts, null, 2));
  });
  return _writeLock;
}

export function clearAccounts() {
  _writeLock = _writeLock.then(() => {
    fs.writeFileSync(FILE_PATH, JSON.stringify([], null, 2));
  });
  return _writeLock;
}

// ─── LocalDB Email (persistent, never deleted) ────────────────────────────────

export function loadEmailDb() {
  if (!fs.existsSync(EMAIL_DB_PATH)) return [];
  try {
    return JSON.parse(fs.readFileSync(EMAIL_DB_PATH, "utf-8"));
  } catch {
    return [];
  }
}

/** Check if email has been used before */
export function isEmailUsed(email) {
  const db = loadEmailDb();
  return db.includes(email);
}

/** Save email to LocalDB after account is successfully created */
export function saveEmailToDb(email) {
  _writeLock = _writeLock.then(() => {
    const db = loadEmailDb();
    if (!db.includes(email)) {
      db.push(email);
      fs.writeFileSync(EMAIL_DB_PATH, JSON.stringify(db, null, 2));
    }
  });
  return _writeLock;
}
