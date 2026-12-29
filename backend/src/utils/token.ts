import "dotenv/config";
import jwt from "jsonwebtoken";

const secret = process.env.JWT_SECRET;

if (!secret || secret.length < 32) {
  throw new Error("JWT_SECRET is missing or too short");
}

export const SESSION_COOKIE = "devtrack_session";
export const SESSION_DURATION = 60 * 60 * 1000;

export const cookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "strict" as const,
  path: "/",
};

export function generateToken(userId: string, sessionId: string) {
  return jwt.sign({}, secret!, {
    algorithm: "HS256",
    subject: userId,
    jwtid: sessionId,
    expiresIn: "1h",
    issuer: "devtrack-api",
    audience: "devtrack-web",
  });
}

export function verifyToken(token: string) {
  const payload = jwt.verify(token, secret!, {
    algorithms: ["HS256"],
    issuer: "devtrack-api",
    audience: "devtrack-web",
  });

  if (
    typeof payload === "string" ||
    !payload.sub ||
    !payload.jti
  ) {
    throw new Error("Invalid token");
  }

  return {
    userId: payload.sub,
    sessionId: payload.jti,
  };
}