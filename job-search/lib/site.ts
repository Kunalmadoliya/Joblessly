export const SITE = {
  name: "Joblessly",
  url:
    process.env.NEXT_PUBLIC_APP_URL ||
    (process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL}` : "http://localhost:3000"),
  title: "Joblessly: stop applying, start calling",
  description:
    "Find the phone numbers and emails a company publishes, send a tailored first email from your Gmail, and get reminded to call back. Built for freshers, students, freelancers and career switchers in India.",
  tagline: "Stop applying. Start calling.",
  shareText: "I'm using Joblessly to find who to call at companies I want to work for. Free to start:",
};
