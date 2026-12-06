type Value = string | number | boolean | null | undefined;
export type LogFields = Record<string, Value>;
type Level = "info" | "warn" | "error";

/**
 * One JSON line per event, written to the stream that matches its level so the
 * host files it as info, warning or error. Fields carry ids, counts, timings
 * and outcomes only: never names, emails, descriptions, amounts, card digits
 * or passwords.
 */
function write(level: Level, event: string, fields: LogFields) {
  const line = JSON.stringify({ level, event, ...fields });
  if (level === "error") console.error(line);
  else if (level === "warn") console.warn(line);
  else console.log(line);
}

export const log = {
  info: (event: string, fields: LogFields = {}) => write("info", event, fields),
  warn: (event: string, fields: LogFields = {}) => write("warn", event, fields),
  error: (event: string, fields: LogFields = {}) => write("error", event, fields),
};

export function errorText(err: unknown): string {
  return err instanceof Error ? `${err.name}: ${err.message}` : String(err);
}
