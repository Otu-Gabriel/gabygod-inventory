import NextAuth from "next-auth";
import { NextRequest } from "next/server";
import { authOptions } from "@/lib/auth";
import {
  enforceRateLimit,
  RATE_LIMITS,
} from "@/lib/rate-limit";

const handler = NextAuth(authOptions);

type RouteContext = { params: Promise<{ nextauth: string[] }> };

function isCredentialsSignIn(pathname: string) {
  return pathname.includes("/callback/credentials");
}

export async function GET(req: NextRequest, context: RouteContext) {
  return handler(req, context);
}

export async function POST(req: NextRequest, context: RouteContext) {
  if (isCredentialsSignIn(req.nextUrl.pathname)) {
    const limited = await enforceRateLimit(req, "auth:login", RATE_LIMITS.login);
    if (limited) return limited;
  }

  return handler(req, context);
}
