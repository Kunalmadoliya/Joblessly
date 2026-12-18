import { dash } from "@better-auth/infra";
import { APIError, betterAuth } from "better-auth";
import { eq } from "drizzle-orm";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { db } from "./db";
import * as schema from "./db/schema";
import { env } from "./env";

export const GMAIL_SCOPES = {
  send: "https://www.googleapis.com/auth/gmail.send",
  modify: "https://www.googleapis.com/auth/gmail.modify",
} as const;

async function googleTokensSaved(userId: string) {
  // Imported here: the Gmail module imports this file.
  const { onGoogleTokensSaved } = await import("@/server/modules/gmail/gmail.service");
  await onGoogleTokensSaved(userId).catch(() => undefined);
}

function createAuth() {
  const e = env();
  return betterAuth({
    secret: e.BETTER_AUTH_SECRET,
    baseURL: e.BETTER_AUTH_URL,
    trustedOrigins: [e.BETTER_AUTH_URL, process.env.VERCEL_URL, process.env.VERCEL_BRANCH_URL]
      .filter((o): o is string => Boolean(o))
      .map((o) => (o.startsWith("http") ? o : `https://${o}`)),
    database: drizzleAdapter(db, {
      provider: "pg",
      schema: {
        user: schema.user,
        session: schema.session,
        account: schema.account,
        verification: schema.verification,
      },
    }),
    emailAndPassword: { enabled: true, minPasswordLength: 10 },
    user: {
      additionalFields: {
        banned: { type: "boolean", defaultValue: false, input: false },
        banReason: { type: "string", required: false, input: false },
      },
    },
    databaseHooks: {
      // New Google tokens saved (sign-in, reconnect or refresh): Gmail works again,
      // so clear the "needs reconnect" mark and the cached access token.
      account: {
        create: {
          after: async (acc) => {
            if (acc.providerId === "google") await googleTokensSaved(acc.userId);
          },
        },
        update: {
          after: async (acc) => {
            if (acc.providerId === "google" && acc.accessToken) await googleTokensSaved(acc.userId);
          },
        },
      },
      session: {
        create: {
          before: async (session) => {
            const u = await db.query.user.findFirst({ where: eq(schema.user.id, session.userId), columns: { banned: true } });
            if (u?.banned) throw new APIError("FORBIDDEN", { message: "This account is blocked. Contact support if you think this is a mistake." });
          },
        },
      },
    },
    socialProviders: e.GOOGLE_CLIENT_ID
      ? {
          google: {
            clientId: e.GOOGLE_CLIENT_ID,
            clientSecret: e.GOOGLE_CLIENT_SECRET,

            accessType: "offline",
            prompt: "select_account consent",
          },
        }
      : undefined,
    account: {

      accountLinking: { enabled: true, trustedProviders: ["google"] },
      encryptOAuthTokens: true,
    },
    session: {
      expiresIn: 60 * 60 * 24 * 30,
      updateAge: 60 * 60 * 24,
      cookieCache: { enabled: true, maxAge: 5 * 60 },
    },
    rateLimit: { enabled: true, window: 60, max: 100 },
    advanced: { useSecureCookies: process.env.NODE_ENV === "production" },
    // dash() reads BETTER_AUTH_API_KEY from the environment.
    plugins: [dash(), nextCookies()],
  });
}

type Auth = ReturnType<typeof createAuth>;
let instance: Auth | undefined;

export function getAuth(): Auth {
  instance ??= createAuth();
  return instance;
}
