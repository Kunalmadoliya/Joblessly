import "server-only";
import {connection, NextResponse} from "next/server";
import {z, ZodError} from "zod";
import {getSessionUser, type SessionUser} from "./session";

export class HttpError extends Error {
  constructor(
    public status: number,
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

type Ctx<P> = {user: SessionUser; params: P; req: Request};

export function authed<P = Record<string, string>, T = unknown>(
  fn: (ctx: Ctx<P>) => Promise<T>,
) {
  return async (req: Request, routeCtx: {params: Promise<P>}) => {
    await connection();
    try {
      const user = await getSessionUser();
      if (!user)
        throw new HttpError(401, "Sign in to continue.", "unauthorized");
      const data = await fn({user, params: await routeCtx.params, req});
      return NextResponse.json({data});
    } catch (err) {
      return toErrorResponse(err);
    }
  };
}

export function toErrorResponse(err: unknown) {
  if (err instanceof HttpError) {
    return NextResponse.json(
      {error: {message: err.message, code: err.code}},
      {status: err.status},
    );
  }
  if (err instanceof ZodError) {
    return NextResponse.json(
      {
        error: {
          message: err.issues[0]?.message ?? "Invalid input.",
          code: "invalid_input",
        },
      },
      {status: 400},
    );
  }
  console.error(err);
  return NextResponse.json(
    {error: {message: "Something failed on our side. Try again."}},
    {status: 500},
  );
}

export async function parseJson<S extends z.ZodType>(
  req: Request,
  schema: S,
): Promise<z.infer<S>> {
  const body = await req.json().catch(() => {
    throw new HttpError(400, "Request body must be JSON.");
  });
  return schema.parse(body);
}
