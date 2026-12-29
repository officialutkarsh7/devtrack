import type { RequestHandler } from "express";
import prisma from "../lib/prisma.js";
import { SESSION_COOKIE, verifyToken } from "../utils/token.js";

export const requireAuth: RequestHandler = async (req, res, next) => {
  res.set("Cache-Control", "no-store");

  const token = req.cookies?.[SESSION_COOKIE];

  if (typeof token !== "string") {
    res.status(401).json({
      success: false,
      message: "Authentication required",
    });
    return;
  }

  let payload;

  try {
    payload = verifyToken(token);
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired session",
    });
    return;
  }

  try {
    const session = await prisma.session.findUnique({
      where: { id: payload.sessionId },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
            role: true,
          },
        },
      },
    });

    if (
      !session ||
      session.userId !== payload.userId ||
      session.expiresAt <= new Date()
    ) {
      res.status(401).json({
        success: false,
        message: "Session expired or invalid",
      });
      return;
    }

    res.locals.user = session.user;
    res.locals.sessionId = session.id;

    next();
  } catch (error) {
    next(error);
  }
};

export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (res.locals.user?.role !== "ADMIN") {
    res.status(403).json({
      success: false,
      message: "Admin access required",
    });
    return;
  }

  next();
};