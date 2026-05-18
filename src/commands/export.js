/**
 * commands/export.js
 * Command: npm run export
 * Export accounts from data/accounts.json to data/result.txt
 */

import chalk from "chalk";
import { resolve } from "path";
import { writeFileSync } from "fs";
import { RESULT_FILE } from "../config.js";
import { loadAccounts } from "../lib/storage.js";
import { printBanner, printSection, printField, printSaved } from "../ui/banner.js";

export async function cmdExport() {
  printBanner();
  printSection("EXPORT");

  const accounts = loadAccounts();

  if (accounts.length === 0) {
    printField(chalk.yellow("⚠"), chalk.yellow("No accounts found in data/accounts.json"));
    printField(chalk.gray("→"), chalk.gray("Run `npm run create` first to generate accounts."));
    console.log();
    return;
  }

  const lines = accounts.map(
    (acc) => `${acc.email}\t${acc.password}\t${acc.fullName || acc.firstName || "-"}`,
  );

  const outputPath = resolve(RESULT_FILE);
  writeFileSync(outputPath, lines.join("\n"), "utf-8");

  printField(chalk.hex("#00D4AA")("✓"), chalk.white(`Exported ${accounts.length} accounts`));
  printField(chalk.gray("→"), chalk.hex("#00A8DE")(outputPath));
  printField(chalk.gray("→"), chalk.gray("Format: email\\tpassword\\tname (tab-separated)"));
  console.log();

  printSaved();
}
