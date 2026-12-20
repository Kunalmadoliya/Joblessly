import { z } from "zod";

const schema = z.object({
  DATABASE_URL: z.url(),
  REDIS_URL: z.url().default("redis://localhost:6380"),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET must be at least 32 characters"),
  BETTER_AUTH_URL: z.url().default("http://localhost:3000"),
  GOOGLE_CLIENT_ID: z.string().default(""),
  GOOGLE_CLIENT_SECRET: z.string().default(""),
  OPENAI_API_KEY: z.string().default(""),
  OPENAI_MODEL: z.string().default("gpt-5.4-mini"),
  OPENAI_EMBEDDING_MODEL: z.string().default("text-embedding-3-small"),
  RAZORPAY_KEY_ID: z.string().default(""),
  RAZORPAY_KEY_SECRET: z.string().default(""),
  RAZORPAY_WEBHOOK_SECRET: z.string().default(""),
  // Optional: reads company websites through Tavily. Without it, our own crawler does.
  TAVILY_API_KEY: z.string().default(""),
  ADMIN_EMAILS: z.string().default(""),
  IMAGEKIT_PUBLIC_KEY: z.string().default(""),
  IMAGEKIT_PRIVATE_KEY: z.string().default(""),
  IMAGEKIT_URL_ENDPOINT: z.string().default(""),
  // Optional: 32 bytes, base64. Without it, a key is derived from BETTER_AUTH_SECRET.
  TOKEN_ENCRYPTION_KEY: z.string().default(""),
  // Reply tracking, auto follow-up and Job Alert Autopilot read Gmail. Off until Google verifies the app.
  GMAIL_SYNC_ENABLED: z.enum(["true", "false"]).default("false"),
});

export type Env = z.infer<typeof schema>;

let cached: Env | undefined;

export function env(): Env {
  if (cached) return cached;
  const vercel = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const parsed = schema.safeParse({
    ...process.env,
    BETTER_AUTH_URL: process.env.BETTER_AUTH_URL || (vercel ? `https://${vercel}` : undefined),
  });
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `  ${i.path.join(".")}: ${i.message}`).join("\n");
    throw new Error(`Invalid environment variables:\n${issues}`);
  }
  cached = parsed.data;
  return cached;
}

export const features = {
  google: () => Boolean(env().GOOGLE_CLIENT_ID && env().GOOGLE_CLIENT_SECRET),
  openai: () => Boolean(env().OPENAI_API_KEY),
  tavily: () => Boolean(env().TAVILY_API_KEY),
  razorpay: () => Boolean(env().RAZORPAY_KEY_ID && env().RAZORPAY_KEY_SECRET),
  imagekit: () => Boolean(env().IMAGEKIT_PUBLIC_KEY && env().IMAGEKIT_PRIVATE_KEY && env().IMAGEKIT_URL_ENDPOINT),
  gmailSync: () => env().GMAIL_SYNC_ENABLED === "true",
};
