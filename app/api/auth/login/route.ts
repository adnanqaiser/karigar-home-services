import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { signSession, SESSION_COOKIE } from "@/lib/jwt";
import {
  checkLoginRateLimit,
  recordFailedLoginAttempt,
  clearLoginAttempts,
} from "@/lib/rate-limit";

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const password = String(body.password || "");

    if (!email || !password) {
      return NextResponse.json(
        { error: "Email and password are required." },
        { status: 400 },
      );
    }

    const forwardedFor = req.headers.get("x-forwarded-for") || "unknown-ip";
    const clientIp = forwardedFor.split(",")[0].trim();
    const rateKey = `${clientIp}:${email}`;

    const limit = await checkLoginRateLimit(rateKey);
    if (!limit.allowed) {
      return NextResponse.json(
        {
          error: `Too many failed login attempts. Try again in ${limit.retryAfterSeconds} seconds.`,
        },
        {
          status: 429,
          headers: { "Retry-After": String(limit.retryAfterSeconds || 60) },
        },
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      await recordFailedLoginAttempt(rateKey);
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 },
      );
    }

    const valid = await bcrypt.compare(password, user.password);
    if (!valid) {
      await recordFailedLoginAttempt(rateKey);
      return NextResponse.json(
        { error: "Invalid email or password." },
        { status: 401 },
      );
    }

    await clearLoginAttempts(rateKey);

    const token = await signSession({
      userId: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
    });

    const redirectTo =
      user.role === "OFFICE"
        ? "/office"
        : user.role === "WORKER"
          ? "/worker"
          : "/customer";

    const res = NextResponse.json({
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
      redirectTo,
    });

    res.cookies.set(SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 24 * 7,
    });

    return res;
  } catch (error) {
    console.error("[LOGIN_ROUTE_ERROR]", error);
    return NextResponse.json(
      { error: "Internal server error during sign-in." },
      { status: 500 },
    );
  }
}
