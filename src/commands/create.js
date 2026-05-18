/**
 * commands/create.js
 * Command: npm run create
 * Create N ChatGPT accounts in parallel with worker pool.
 */

import chalk from "chalk";
import readline from "readline";
import { writeFileSync, existsSync, unlinkSync } from "fs";
import { resolve } from "path";
import {
  BATCH_SIZE,
  RESULT_FILE,
  PASSWORD,
  ACCOUNT_API_URL,
  ACCOUNT_API_KEY,
  OTP_TIMEOUT,
  OTP_POLL,
} from "../config.js";
import { createAccountGenerator } from "../lib/email-gen.js";
import { createOtpWaiter } from "../lib/otp.js";
import { registerAccount, TOTAL_STEPS } from "../lib/register.js";
import {
  saveAccount,
  clearAccounts,
  isEmailUsed,
  saveEmailToDb,
} from "../lib/storage.js";
import {
  printBanner,
  printSection,
  printField,
  printResult,
  printSaved,
} from "../ui/banner.js";
import { LiveDisplay } from "../ui/display.js";

// ─── Helper: Prompt Input ─────────────────────────────────────────────────────

function ask(question) {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
  return new Promise((resolve) =>
    rl.question(question, (ans) => {
      rl.close();
      resolve(ans.trim());
    }),
  );
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// ─── Auto-Export ──────────────────────────────────────────────────────────────

function autoExport(allResults) {
  if (allResults.length === 0) return;
  const lines = allResults.map(
    (acc) =>
      `${acc.email}\t${acc.password}\t${acc.fullName || acc.firstName || "-"}`,
  );
  writeFileSync(resolve(RESULT_FILE), lines.join("\n"), "utf-8");
}

// ─── Format Duration ──────────────────────────────────────────────────────────

function formatDuration(ms) {
  const s = Math.floor(ms / 1000) % 60;
  const m = Math.floor(ms / 60000);
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

// ─── Main Command ─────────────────────────────────────────────────────────────

export async function cmdCreate() {
  printBanner();

  // ─── CONFIGURATION ─────────────────────────────────────────────────────
  printSection("CONFIGURATION");

  const countInput = await ask(
    chalk.hex("#00D4AA")("  | ") +
      chalk.hex("#00D4AA")("❯ ") +
      chalk.white("How many accounts to create? "),
  );
  const count = Math.max(1, parseInt(countInput) || 1);

  const emailSuffix = await ask(
    chalk.hex("#00D4AA")("  | ") +
      chalk.hex("#00D4AA")("❯ ") +
      chalk.white("Email suffix (leave empty for none): "),
  );

  // ─── INFO ──────────────────────────────────────────────────────────────
  printSection("INFO");

  const suffixDisplay = emailSuffix
    ? chalk.white(`"${emailSuffix}"`) +
      chalk.gray(` → e.g. johndoe${emailSuffix}@domain.xyz`)
    : chalk.gray("none");

  printField(
    chalk.hex("#00D4AA")("✓"),
    chalk.gray("Accounts: ") +
      chalk.white.bold(count) +
      chalk.gray(" │ Workers: ") +
      chalk.white.bold(Math.min(count, BATCH_SIZE)) +
      chalk.gray(" │ Steps: ") +
      chalk.white.bold(TOTAL_STEPS),
  );
  printField(
    chalk.hex("#00D4AA")("✓"),
    chalk.gray("API: ") + chalk.hex("#00A8DE")(ACCOUNT_API_URL),
  );
  printField(chalk.hex("#00D4AA")("✓"), chalk.gray("Suffix: ") + suffixDisplay);

  // ─── Clear Old Data ────────────────────────────────────────────────────
  await clearAccounts();
  const resultPath = resolve(RESULT_FILE);
  if (existsSync(resultPath)) unlinkSync(resultPath);
  printField(chalk.hex("#FFD700")("⟳"), chalk.gray("Previous data cleared"));

  // ─── Initialize Factories ──────────────────────────────────────────────
  const generateAccount = createAccountGenerator({
    apiUrl: ACCOUNT_API_URL,
    apiKey: ACCOUNT_API_KEY,
    password: PASSWORD,
  });

  const waitForOtp = createOtpWaiter({
    apiUrl: ACCOUNT_API_URL,
    apiKey: ACCOUNT_API_KEY,
    timeout: OTP_TIMEOUT,
    pollInterval: OTP_POLL,
  });

  // ─── PROCESSING ────────────────────────────────────────────────────────
  printSection("PROCESSING");

  const workerCount = Math.min(count, BATCH_SIZE);
  let nextAccountIndex = 0;
  let totalSuccess = 0;
  const allResults = new Array(count);
  const startTime = Date.now();

  const liveDisplay = new LiveDisplay(count);
  liveDisplay.initialRender();

  const workers = Array.from({ length: workerCount }, () =>
    (async () => {
      while (true) {
        if (nextAccountIndex >= count) return;
        const accountIndex = nextAccountIndex++;

        const MAX_RETRIES = 3;
        let success = false;

        for (let retry = 0; retry < MAX_RETRIES && !success; retry++) {
          let account;

          try {
            liveDisplay.updateRow(accountIndex, {
              email: "-",
              step: 0,
              status:
                retry > 0
                  ? `Retry ${retry}/${MAX_RETRIES}...`
                  : "Creating email...",
              done: false,
              success: false,
            });

            account = await generateAccount();

            if (isEmailUsed(account.email)) {
              liveDisplay.updateRow(accountIndex, {
                status: "Email collision, retrying...",
              });
              await sleep(1000);
              continue;
            }
          } catch (err) {
            liveDisplay.updateRow(accountIndex, {
              email: "-",
              step: 0,
              status: `Email gen failed: ${err.message.substring(0, 25)}`,
              done: false,
              success: false,
            });
            await sleep(2000 + Math.random() * 2000);
            continue;
          }

          liveDisplay.updateRow(accountIndex, {
            email: account.email,
            step: 0,
            status: "Starting registration...",
            done: false,
            success: false,
          });

          try {
            const result = await registerAccount(account, {
              askOtpFn: waitForOtp,
              onProgress: (step, msg) => {
                liveDisplay.updateRow(accountIndex, {
                  step,
                  status: msg,
                });
              },
            });

            await saveAccount(result);
            await saveEmailToDb(account.email);

            allResults[accountIndex] = result;
            totalSuccess++;
            success = true;

            liveDisplay.updateRow(accountIndex, {
              step: TOTAL_STEPS,
              status: "Complete ✓",
              done: true,
              success: true,
            });
          } catch (err) {
            liveDisplay.updateRow(accountIndex, {
              step: 0,
              status: `Failed: ${err.message.substring(0, 30)}`,
              done: false,
              success: false,
            });
            await sleep(3000 + Math.random() * 3000);
          }
        }

        if (!success) {
          liveDisplay.updateRow(accountIndex, {
            step: 0,
            status: "Failed (max retries) ✗",
            done: true,
            success: false,
          });
        }
      }
    })(),
  );

  await Promise.allSettled(workers);

  // ─── RESULT ────────────────────────────────────────────────────────────
  const validResults = allResults.filter(Boolean);
  autoExport(validResults);

  const duration = formatDuration(Date.now() - startTime);

  console.log();
  printResult({
    total: count,
    success: totalSuccess,
    failed: count - totalSuccess,
    duration,
  });

  printSaved();
}
