import type { RequestHandler } from "express";
import { z } from "zod";
import prisma from "../lib/prisma.js";

import {
  hashPassword,
  verifyPassword,
} from "../utils/password.js";

import {
  generateToken,
  SESSION_COOKIE,
  SESSION_DURATION,
  cookieOptions,
} from "../utils/token.js";

const registerSchema = z.object({
  name: z.string().trim().min(2).max(80),
  email: z.string().trim().email().max(254).toLowerCase(),
  password: z.string().min(12).max(128),
});

const loginSchema = z.object({
  email: z.string().trim().email().max(254).toLowerCase(),
  password: z.string().min(1).max(128),
});

const userFields = {
  id: true,
  name: true,
  email: true,
  role: true,
} as const;

export const register: RequestHandler = async (req, res, next) => {
  try {
    const result = registerSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid registration details. Password must be at least 12 characters.",
      });
      return;
    }

    const { name, email, password } = result.data;

    const user = await prisma.user.create({
      data: {
        name,
        email,
        passwordHash: await hashPassword(password),
      },
      select: userFields,
    });

    res.status(201).json({
      success: true,
      message: "Registration successful",
      data: user,
    });
  } catch (error) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === "P2002"
    ) {
      res.status(409).json({
        success: false,
        message: "Unable to register with this email",
      });
      return;
    }

    next(error);
  }
};

export const login: RequestHandler = async (req, res, next) => {
  try {
    const result = loginSchema.safeParse(req.body);

    if (!result.success) {
      res.status(400).json({
        success: false,
        message: "Invalid login details",
      });
      return;
    }

    const { email, password } = result.data;

    const user = await prisma.user.findUnique({
      where: { email },
    });

    if (!user) {
      await hashPassword(password);
    }

    if (!user || !(await verifyPassword(password, user.passwordHash))) {
      res.status(401).json({
        success: false,
        message: "Invalid email or password",
      });
      return;
    }

    const session = await prisma.session.create({
      data: {
        userId: user.id,
        expiresAt: new Date(Date.now() + SESSION_DURATION),
      },
    });

    const token = generateToken(user.id, session.id);

    res.cookie(SESSION_COOKIE, token, {
      ...cookieOptions,
      maxAge: SESSION_DURATION,
    });

    res.json({
      success: true,
      message: "Login successful",
      data: {
        id: user.id,
        name: user.name,
        email: user.email,
        role: user.role,
      },
    });
  } catch (error) {
    next(error);
  }
};

export const getMe: RequestHandler = (_req, res) => {
  res.json({
    success: true,
    data: res.locals.user,
  });
};

export const logout: RequestHandler = async (_req, res, next) => {
  try {
    await prisma.session.deleteMany({
      where: { id: res.locals.sessionId },
    });

    res.clearCookie(SESSION_COOKIE, cookieOptions);

    res.json({
      success: true,
      message: "Logged out successfully",
    });
  } catch (error) {
    next(error);
  }
};