export class GmailNotConnected extends Error {
  constructor(public missing: "send" | "modify" | "reconnect") {
    super(
      missing === "send"
        ? "Connect Gmail to send emails."
        : missing === "modify"
          ? "Allow inbox access to sort replies."
          : "Gmail stopped accepting Joblessly's access. Reconnect Gmail in Settings.",
    );
  }
}

/** A 403 for a permission this person never gave, not for a limit or a setting on our side. */
export const isMissingPermission = (status: number, detail: string) => status === 403 && /insufficientPermissions|ACCESS_TOKEN_SCOPE_INSUFFICIENT|insufficient authentication scopes/i.test(detail);
