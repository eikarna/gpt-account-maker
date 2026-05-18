/**
 * ui/banner.js
 * Premium terminal UI for ATMOSPREM.
 * Uses figlet for dynamic ASCII art generation.
 */

import { readFileSync } from "fs";
import { resolve, dirname } from "path";
import { fileURLToPath } from "url";
import chalk from "chalk";
import figlet from "figlet";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(__dirname, "../../package.json"), "utf-8"));

const VERSION = `v${pkg.version}`;

export function printBanner() {
  const art = figlet.textSync("ATMOSPREM", {
    font: "ANSI Shadow",
    horizontalLayout: "default",
  });

  const colors = [
    "#00D4AA", "#00C9B7", "#00BEC4", "#00B3D1", "#00A8DE",
    "#009DEB", "#0092F8", "#1A87FF", "#337CFF", "#4D71FF",
    "#6666FF", "#805BFF", "#9950FF", "#B345FF", "#CC3AFF",
  ];

  const lines = art.split("\n");
  lines.forEach((line, i) => {
    const color = colors[i % colors.length];
    console.log(chalk.hex(color)(`    ${line}`));
  });

  console.log();
  console.log(chalk.gray("  " + "─".repeat(52)));
  console.log();
  console.log(
    chalk.gray("  (Premium Account Creator - ") +
    chalk.hex("#00D4AA")(VERSION) +
    chalk.gray(")")
  );
  console.log(
    chalk.hex("#00D4AA")("  └ ") +
    chalk.gray("GITHUB    : ") +
    chalk.hex("#00A8DE")("https://github.com/atmosprem/gpt-account-maker.git")
  );
  console.log(
    chalk.hex("#00D4AA")("  └ ") +
    chalk.gray("CHANNEL   : ") +
    chalk.hex("#00A8DE")("https://whatsapp.com/channel/0029Vb7t5E8EKyZR4x25pn2Z")
  );
  console.log(
    chalk.hex("#00D4AA")("  └ ") +
    chalk.gray("COMMUNITY : ") +
    chalk.hex("#00A8DE")("https://t.me/bromaker_ch")
  );
}

export function printSection(title) {
  console.log();
  console.log(
    chalk.hex("#00D4AA")("  ┌─ ") +
    chalk.bold.white(title)
  );
}

export function printField(icon, text) {
  console.log(
    chalk.hex("#00D4AA")("  | ") + icon + " " + text
  );
}

export function printResult(stats) {
  const { total, success, failed, duration } = stats;
  const rate = total > 0 ? ((success / total) * 100).toFixed(1) + "%" : "0.0%";

  printSection("RESULT");
  console.log(chalk.hex("#00D4AA")("  | ") + chalk.gray("> Total:      ") + chalk.white(total));
  console.log(chalk.hex("#00D4AA")("  | ") + chalk.gray("> Success:    ") + chalk.green(success));
  console.log(chalk.hex("#00D4AA")("  | ") + chalk.gray("> Failed:     ") + chalk.red(failed));
  console.log(chalk.hex("#00D4AA")("  | ") + chalk.gray("> Rate:       ") + chalk.hex("#00D4AA")(rate));
  console.log(chalk.hex("#00D4AA")("  | ") + chalk.gray("> Duration:   ") + chalk.white(duration));
  console.log();
}

export function printSaved() {
  console.log(
    chalk.gray("  📁 Saved: ") +
    chalk.hex("#00D4AA")("data/accounts.json") +
    chalk.gray(" & ") +
    chalk.hex("#00D4AA")("data/result.txt")
  );
  console.log(
    chalk.gray("  📧 Mail: ") +
    chalk.hex("#00A8DE")("https://mail.gopretstudio.com") +
    chalk.gray(" (access your email inbox here)")
  );
  console.log();
}
