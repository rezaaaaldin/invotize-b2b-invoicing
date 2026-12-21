import { NextResponse, type NextRequest } from "next/server";

const SESSION_COOKIE_NAME = "invotize_session";
const PROTECTED_PREFIXES = ["/estimates", "/invoices", "/clients"];

function getJwtSecret(): Uint8Array<ArrayBuffer> {
  const secret = process.env.JWT_SECRET;
  const raw = secret
    ? secret
    : process.env.NODE_ENV === "production"
      ? (() => {
          throw new Error(
            "JWT_SECRET environment variable must be set in production."
          );
        })()
      : "invotize-local-dev-secret-only";
  const encoded = new TextEncoder().encode(raw);
  const copy = new Uint8Array(new ArrayBuffer(encoded.byteLength));
  copy.set(encoded);
  return copy;
}

function base64UrlToBytes(input: string): Uint8Array<ArrayBuffer> {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padded = normalized + "=".repeat((4 - (normalized.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Pure Web Crypto HS256 JWT verification — 100% Edge Runtime native with zero Node.js warnings.
 */
async function hasValidSession(token: string | undefined): Promise<boolean> {
  if (!token) return false;
  try {
    const parts = token.split(".");
    if (parts.length !== 3) return false;

    const header = JSON.parse(
      new TextDecoder().decode(base64UrlToBytes(parts[0]))
    ) as { alg?: string };
    if (header.alg !== "HS256") return false;

    const key = await crypto.subtle.importKey(
      "raw",
      getJwtSecret(),
      { name: "HMAC", hash: "SHA-256" },
      false,
      ["verify"]
    );

    const signature = base64UrlToBytes(parts[2]);
    const rawData = new TextEncoder().encode(`${parts[0]}.${parts[1]}`);
    const data = new Uint8Array(new ArrayBuffer(rawData.byteLength));
    data.set(rawData);
    const valid = await crypto.subtle.verify("HMAC", key, signature, data);
    if (!valid) return false;

    const payload = JSON.parse(
      new TextDecoder().decode(base64UrlToBytes(parts[1]))
    ) as Record<string, unknown>;

    if (typeof payload.exp === "number" && payload.exp * 1000 <= Date.now()) {
      return false;
    }

    return (
      typeof payload.userId === "string" &&
      typeof payload.email === "string" &&
      typeof payload.name === "string"
    );
  } catch {
    return false;
  }
}

export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  if (pathname.startsWith("/api/") || pathname.startsWith("/_next/")) {
    return NextResponse.next();
  }

  const isProtected =
    pathname === "/" ||
    PROTECTED_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    );

  if (!isProtected) {
    return NextResponse.next();
  }

  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  const authenticated = await hasValidSession(token);

  if (!authenticated) {
    return NextResponse.redirect(new URL("/login", req.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/",
    "/estimates/:path*",
    "/invoices/:path*",
    "/clients/:path*",
  ],
};
