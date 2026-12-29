// What is wrong with a script or a video. Everything is collected and reported at once: one round trip to fix
// five mistakes costs far less than five round trips.

export interface Problem {
  level: "error" | "warn";
  code: string;
  line: number;
  message: string;
  fix: string;
}

export class Problems {
  list: Problem[] = [];

  error(code: string, line: number, message: string, fix = ""): void {
    this.list.push({ level: "error", code, line, message, fix });
  }

  warn(code: string, line: number, message: string, fix = ""): void {
    this.list.push({ level: "warn", code, line, message, fix });
  }

  get errors(): Problem[] {
    return this.list.filter((p) => p.level === "error");
  }

  get warnings(): Problem[] {
    return this.list.filter((p) => p.level === "warn");
  }

  print(file: string, limit = 12): string {
    const sorted = [...this.errors, ...this.warnings];
    const rows = sorted.slice(0, limit).map((p) => `${p.level === "error" ? "E" : "W"} ${p.code} ${file}:${p.line} ${p.message}${p.fix ? ` Fix: ${p.fix}` : ""}`);
    if (sorted.length > limit) rows.push(`... and ${sorted.length - limit} more in report.json`);
    return rows.join("\n");
  }
}

/** How many letters have to change to make one word of another. */
export function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next.push(Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + +(a[i - 1] !== b[j - 1])));
    row = next;
  }
  return row[b.length];
}

/** The closest of `options` to a misspelt `word`, or "" when nothing is close. */
export function nearest(word: string, options: Iterable<string>): string {
  const a = word.toLowerCase();
  let best = "";
  let least = Math.max(2, Math.floor(a.length / 2)) + 1;
  for (const option of options) {
    const b = option.toLowerCase();
    if (a.length > 2 && (b.startsWith(a) || a.startsWith(b))) return option;
    const far = apart(a, b);
    if (far < least) [best, least] = [option, far];
  }
  return best;
}
