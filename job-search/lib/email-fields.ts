export type EmailFields = { toAddress: string; subject: string; body: string };

const ADDRESS = /^[A-Za-z0-9_'+-]+(\.[A-Za-z0-9_'+-]+)*@([A-Za-z0-9][A-Za-z0-9-]*\.)+[A-Za-z]{2,}$/;

/** What is wrong with an email before it can be saved or sent. The server checks again with `emailEditInput`; a test keeps the two in step. */
export function emailProblems({ toAddress, subject, body }: EmailFields): Partial<EmailFields> {
  const title = subject.trim(), text = body.trim();
  return {
    ...(ADDRESS.test(toAddress) ? {} : { toAddress: "Enter a valid email address." }),
    ...(title.length < 3 ? { subject: "Add a subject." } : title.length > 140 ? { subject: "Keep the subject under 140 characters." } : {}),
    ...(text.length < 20 ? { body: "The email is too short to send." } : text.length > 4000 ? { body: "Keep the email under 4,000 characters." } : {}),
  };
}

/** What is wrong with a company search, if anything. */
export const searchProblem = (query: string) => (query.trim().length < 2 ? "Type at least 2 characters." : query.trim().length > 120 ? "Keep it under 120 characters." : null);
