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
