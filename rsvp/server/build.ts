// Bundles the Apps Script server into one file: rsvp/apps-script/Code.js. Run: npm run rsvp:build
// Apps Script only sees top-level function declarations, so each entry point gets a small global stub.

import { build } from "esbuild";
import { fileURLToPath } from "node:url";

const ENTRY_POINTS = ["doGet", "doPost", "onOpen", "setUpSecrets", "createInvitationLinks", "installDailyCleanup", "dailyCleanup"];

export async function buildAppsScript(outfile: string) {
  await build({
    entryPoints: [fileURLToPath(new URL("./gas/main.ts", import.meta.url))],
    outfile,
    bundle: true,
    format: "iife",
    globalName: "RSVP",
    target: "es2020",
    legalComments: "inline",
    banner: { js: "// Built by rsvp/server/build.ts from rsvp/server/gas/main.ts. Do not edit by hand; edit the source and rebuild." },
    footer: { js: ENTRY_POINTS.map((name) => `function ${name}(e) { return RSVP.${name}(e); }`).join("\n") },
    logLevel: "warning",
  });
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  await buildAppsScript(fileURLToPath(new URL("../apps-script/Code.js", import.meta.url)));
  console.log("Built rsvp/apps-script/Code.js");
}
