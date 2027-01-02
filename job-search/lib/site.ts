export const SITE = {
  name: "Joblessly",
  url:
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  title: "Joblessly: Find HR Emails and Phone Numbers for Jobs",
  description:
    "Find the HR emails and phone numbers companies publish, email them from your Gmail and get call-back reminders. Free to start for freshers in India.",
  tagline: "Stop applying. Start calling.",
  /** What a friend gets. It has its own picture and title in chat apps. */
  invitePath: "/invite",
  shareText: "I'm using Joblessly to find who to call at companies I want to work for. Free to start:",
};
