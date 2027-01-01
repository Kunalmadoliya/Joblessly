export const GMAIL_SCOPES = {
  send: "https://www.googleapis.com/auth/gmail.send",
  modify: "https://www.googleapis.com/auth/gmail.modify",
} as const;

/**
 * Reading Gmail (Replies, Job alerts, All mail) needs gmail.modify, a restricted scope with a yearly security
 * assessment. While this is off we ask only for gmail.send, and never read a mailbox, whatever was granted before.
 * It is on only for the local demo (npm run dev:demo). A production build always has it off.
 * Before turning it on for everyone: get gmail.modify approved by Google, then update the privacy policy and the README.
 */
export const INBOX_ACCESS: boolean = process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_INBOX_ACCESS === "true";

/** What the Connect Gmail button asks for. It must match the scopes listed in the Google Cloud console. */
export const CONNECT_SCOPES: string[] = INBOX_ACCESS ? [GMAIL_SCOPES.send, GMAIL_SCOPES.modify] : [GMAIL_SCOPES.send];

const listed = (scope: string | null | undefined) => scope?.split(/[ ,]+/) ?? [];
export const allowsSend = (scope: string | null | undefined) => listed(scope).some((s) => s === GMAIL_SCOPES.send || s === GMAIL_SCOPES.modify);
export const allowsRead = (scope: string | null | undefined) => INBOX_ACCESS && listed(scope).includes(GMAIL_SCOPES.modify);
