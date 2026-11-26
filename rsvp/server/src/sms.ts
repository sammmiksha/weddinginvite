import { SmsError, type Http, type Sender, type SmsKind } from "./ports.ts";

/** Must match the registered DLT template character for character; {code} is the template's variable. */
export const otpText = (code: string) => `Your RSVP verification code is ${code}. Valid for 5 minutes. Do not share it with anyone.`;

/** The confirmation text: no name, no details, nothing personal. Needs its own DLT template (see SETUP.md). */
export const CONFIRM_TEXT = "Your RSVP has been received. Thank you.";

export interface Msg91Config {
  authKey: string;
  senderId: string;
  otpTemplateId: string;
  /** "" when no confirmation template is registered */
  confirmTemplateId: string;
}

const MSG91_URL = "https://api.msg91.com/api/v2/sendsms";
const TIMEOUT_MS = 10_000;

/**
 * MSG91's transactional SMS API: the exact DLT-registered text, the sender ID and the DLT template id, posted as
 * JSON with the auth key in a header (so nothing personal sits in a URL).
 */
export class Msg91Sender implements Sender {
  readonly kind = "msg91" as const;
  private config: Msg91Config;
  private http: Http;

  constructor(config: Msg91Config, http: Http) {
    if (!config.authKey || !/^[A-Z]{6}$/.test(config.senderId) || !config.otpTemplateId) throw new SmsError("config");
    this.config = config;
    this.http = http;
  }

  send(to: string, text: string, kind: SmsKind) {
    const template = kind === "otp" ? this.config.otpTemplateId : this.config.confirmTemplateId;
    if (!template) throw new SmsError("config");
    const body = JSON.stringify({
      sender: this.config.senderId,
      route: "4",
      country: "91",
      DLT_TE_ID: template,
      sms: [{ message: text, to: [to] }],
    });
    let res: { status: number; body: string };
    try {
      res = this.http.post(MSG91_URL, { authkey: this.config.authKey, "content-type": "application/json" }, body, TIMEOUT_MS);
    } catch (e) {
      throw new SmsError(e instanceof SmsError ? e.reason : "timeout");
    }
    let reply: { type?: string } = {};
    try {
      reply = JSON.parse(res.body);
    } catch {
      // a non-JSON answer is a provider fault, handled below
    }
    if (res.status !== 200 || reply.type !== "success") throw new SmsError("provider");
  }
}
