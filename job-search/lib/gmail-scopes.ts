export const GMAIL_SCOPES = {
  send: "https://www.googleapis.com/auth/gmail.send",
  modify: "https://www.googleapis.com/auth/gmail.modify",
} as const;

/**
 * Reading Gmail (Replies, Job alerts, All mail) needs gmail.modify, a restricted scope with a yearly security
 * assessment. It is on for everyone while Google reviews it. Until Google approves it, people who allow it see an
 * "unverified app" warning and count towards a 100-person limit.
 * To switch it off, set NEXT_PUBLIC_INBOX_ACCESS=false and deploy again: we then never read a mailbox, whatever was
 * granted before. The privacy policy, terms, FAQ and pricing follow this switch.
 */
export const INBOX_ACCESS: boolean = process.env.NEXT_PUBLIC_INBOX_ACCESS !== "false";

/**
 * What we ask Google for. Each scope must be listed in the Google Cloud console. Reading is asked for only by the
 * features that read, so people who just want to send never see the warning.
 */
export const connectScopes = (inbox: boolean): string[] => (INBOX_ACCESS && inbox ? [GMAIL_SCOPES.send, GMAIL_SCOPES.modify] : [GMAIL_SCOPES.send]);

const listed = (scope: string | null | undefined) => scope?.split(/[ ,]+/) ?? [];
export const allowsSend = (scope: string | null | undefined) => listed(scope).some((s) => s === GMAIL_SCOPES.send || s === GMAIL_SCOPES.modify);
export const allowsRead = (scope: string | null | undefined) => INBOX_ACCESS && listed(scope).includes(GMAIL_SCOPES.modify);
