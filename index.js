#!/usr/bin/env node
/**
 * ATMOSPREM - ChatGPT Account Creator
 *
 * Commands:
 *   npm run create    Create accounts (interactive)
 *   npm run export    Export accounts to data/result.txt
 */

import chalk from "chalk";
import { cmdCreate } from "./src/commands/create.js";
import { cmdExport } from "./src/commands/export.js";
import { printBanner } from "./src/ui/banner.js";

const [, , command] = process.argv;

try {
  switch (command) {
    case "create":
      await cmdCreate();
      break;
    case "export":
      await cmdExport();
      break;
    default:
      printBanner();
      console.log(`\n${chalk.bold.white("  Commands:")}\n`);
      const cmds = [
        ["npm run create", "Create new ChatGPT accounts (interactive)"],
        ["npm run export", "Export accounts to data/result.txt"],
      ];
      cmds.forEach(([cmd, desc]) =>
        console.log(
          `    ${chalk.hex("#00D4AA")(cmd.padEnd(24))} ${chalk.gray("→")} ${chalk.white(desc)}`,
        ),
      );
      console.log();
  }
} catch (err) {
  console.error(chalk.red(`\n  ✖ Fatal: ${err.message}`));
  process.exit(1);
}
