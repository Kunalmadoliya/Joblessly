export const SITE = {
  name: "Joblessly",
  url:
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  title: "Joblessly: Find HR Emails and Phone Numbers for Jobs",
  description:
    "Find the HR emails and phone numbers companies publish, send a tailored email from your Gmail and get call-back reminders. Free for freshers and students in India.",
  tagline: "Stop applying. Start calling.",
  shareText: "I'm using Joblessly to find who to call at companies I want to work for. Free to start:",
};
