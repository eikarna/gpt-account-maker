/**
 * ui/display.js
 * Live terminal display with progress bars, status indicators,
 * and real-time updates for concurrent account creation.
 */

import chalk from "chalk";
import { TOTAL_STEPS } from "../lib/register.js";

const BAR_WIDTH = 22;
const EMAIL_WIDTH = 32;
const STATUS_WIDTH = 38;

// ─── Progress Bar Renderer ────────────────────────────────────────────────────

function renderBar(step, total) {
  const pct = Math.round((step / total) * 100);
  const filled = Math.round((step / total) * BAR_WIDTH);
  const empty = BAR_WIDTH - filled;

  const filledChar = "━";
  const emptyChar = "╌";

  let bar, pctStr;

  if (pct === 100) {
    bar =
      chalk.hex("#00D4AA")(filledChar.repeat(filled)) +
      chalk.gray(emptyChar.repeat(empty));
    pctStr = chalk.hex("#00D4AA").bold(`${pct}%`);
  } else if (pct >= 60) {
    bar =
      chalk.hex("#FFD700")(filledChar.repeat(filled)) +
      chalk.gray(emptyChar.repeat(empty));
    pctStr = chalk.hex("#FFD700")(`${pct}%`);
  } else if (pct > 0) {
    bar =
      chalk.hex("#00A8DE")(filledChar.repeat(filled)) +
      chalk.gray(emptyChar.repeat(empty));
    pctStr = chalk.hex("#00A8DE")(`${pct}%`);
  } else {
    bar = chalk.gray(emptyChar.repeat(BAR_WIDTH));
    pctStr = chalk.gray("0%");
  }

  return `${bar} ${String(pctStr).padStart(4)}`;
}

// ─── Truncate Helper ──────────────────────────────────────────────────────────

function truncate(str, maxLen) {
  if (str.length <= maxLen) return str.padEnd(maxLen);
  return str.slice(0, maxLen - 1) + "…";
}

// ─── Status Icons ─────────────────────────────────────────────────────────────

function getIcon(row) {
  if (row.done && row.success) return chalk.hex("#00D4AA")("◉");
  if (row.done && !row.success) return chalk.red("◉");
  if (row.step > 0) return chalk.hex("#FFD700")("◎");
  return chalk.gray("○");
}

// ─── Live Display Class ───────────────────────────────────────────────────────

export class LiveDisplay {
  constructor(totalCount) {
    this.totalCount = totalCount;
    this.numberWidth = Math.max(2, String(totalCount).length);
    this.rows = Array.from({ length: totalCount }, () => ({
      email: "-",
      step: 0,
      status: "Queued",
      done: false,
      success: false,
    }));
    this.rendered = false;
    this._pendingRender = false;
    this.startTime = Date.now();
  }

  updateRow(rowIdx, data) {
    Object.assign(this.rows[rowIdx], data);
    if (!this._pendingRender) {
      this._pendingRender = true;
      queueMicrotask(() => {
        this._pendingRender = false;
        this._render();
      });
    }
  }

  _renderStatsLine() {
    const elapsed = this._getElapsed();
    const done = this.rows.filter((r) => r.done).length;
    const success = this.rows.filter((r) => r.done && r.success).length;
    const failed = this.rows.filter((r) => r.done && !r.success).length;
    const active = this.rows.filter((r) => !r.done && r.step > 0).length;

    return (
      chalk.hex("#00D4AA")("  │ ") +
      chalk.gray("⏱ ") +
      chalk.white(elapsed) +
      "  " +
      chalk.hex("#00D4AA")("✓ ") +
      chalk.hex("#00D4AA")(success) +
      "  " +
      chalk.red("✗ ") +
      chalk.red(failed) +
      "  " +
      chalk.hex("#FFD700")("⟳ ") +
      chalk.hex("#FFD700")(active) +
      "  " +
      chalk.gray(`[${done}/${this.totalCount}]`)
    );
  }

  _getElapsed() {
    const ms = Date.now() - this.startTime;
    const s = Math.floor(ms / 1000) % 60;
    const m = Math.floor(ms / 60000);
    return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  }

  _render() {
    // Layout: 1 stats line + 1 blank line + N rows = 2 + totalCount
    const totalLines = 2 + this.totalCount;

    if (this.rendered) {
      process.stdout.write(`\x1B[${totalLines}A`);
    }

    // Stats line
    process.stdout.write(`\x1B[2K${this._renderStatsLine()}\n`);

    // Blank separator
    process.stdout.write(`\x1B[2K\n`);

    // Render rows
    for (let i = 0; i < this.totalCount; i++) {
      const s = this.rows[i];
      const num = String(i + 1).padStart(this.numberWidth, "0");
      const icon = getIcon(s);
      const emailStr = truncate(s.email, EMAIL_WIDTH);
      const bar = renderBar(s.step, TOTAL_STEPS);
      const statusStr = truncate(s.status, STATUS_WIDTH);

      let emailColor, statusColor;
      if (s.done && s.success) {
        emailColor = chalk.hex("#00D4AA");
        statusColor = chalk.hex("#00D4AA");
      } else if (s.done && !s.success) {
        emailColor = chalk.red;
        statusColor = chalk.red;
      } else if (s.step > 0) {
        emailColor = chalk.white.bold;
        statusColor = chalk.gray;
      } else {
        emailColor = chalk.gray;
        statusColor = chalk.gray.dim;
      }

      process.stdout.write(
        `\x1B[2K  ${chalk.gray(num + ".")} ${icon} ${emailColor(emailStr)} ${chalk.gray("│")} ${bar} ${chalk.gray("│")} ${statusColor(statusStr)}\n`,
      );
    }

    this.rendered = true;
  }

  initialRender() {
    this._render();
  }
}
