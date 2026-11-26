import type { Sender, SmsKind } from "./ports.ts";

/**
 * Development only: prints the message (with its code) to the server console and sends nothing. It refuses to be
 * created when ENV or NODE_ENV says production, and the production Apps Script bundle does not contain it at all
 * (rsvp/server/build.ts builds without this file; a test checks the bundle).
 */
export class ConsoleSender implements Sender {
  readonly kind = "console" as const;
  private print: (line: string) => void;

  constructor(env: Record<string, string | undefined>, print: (line: string) => void) {
    if (env.ENV === "production" || env.NODE_ENV === "production") throw new Error("ConsoleSender cannot run in production");
    if (env.ENV !== "development") throw new Error("ConsoleSender needs ENV=development");
    this.print = print;
  }

  send(to: string, text: string, kind: SmsKind) {
    this.print(`[dev sms · ${kind} · not sent] to ******${to.slice(-4)}: ${text}`);
  }
}
