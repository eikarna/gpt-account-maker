/**
 * config.js
 * Loads config.json and exports all constants.
 */

import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";

const __dirname = dirname(fileURLToPath(import.meta.url));
const raw = readFileSync(resolve(__dirname, "../config.json"), "utf-8");
const config = JSON.parse(raw);

// ─── Account / Email Service ──────────────────────────────────────────────────
export const PASSWORD = config.password;
export const ACCOUNT_API_URL = config.account.apiUrl;
export const ACCOUNT_API_KEY = config.account.apiKey;

// ─── Process ──────────────────────────────────────────────────────────────────
export const BATCH_SIZE = config.batchSize;

// ─── OTP ──────────────────────────────────────────────────────────────────────
export const OTP_TIMEOUT = config.otp.timeout;
export const OTP_POLL = config.otp.pollInterval;

// ─── File Paths ───────────────────────────────────────────────────────────────
export const ACCOUNTS_FILE = config.paths.accounts;
export const RESULT_FILE = config.paths.result;
export const EMAIL_DB_FILE = config.paths.emailDb;
