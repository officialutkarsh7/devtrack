import express from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import router from "./routes/index.js";
import { errorHandler } from "./middleware/error.middleware.js";

const app = express();

const frontendOrigin =
  process.env.FRONTEND_ORIGIN || "http://localhost:3000";

app.use(cors({
  origin: frontendOrigin,
  credentials: true,
}));

app.use(express.json({ limit: "16kb" }));
app.use(cookieParser());

// Protect state-changing requests from untrusted origins
app.use((req, res, next) => {
  if (["GET", "HEAD", "OPTIONS"].includes(req.method)) {
    next();
    return;
  }

  if (req.get("origin") !== frontendOrigin) {
    res.status(403).json({
      success: false,
      message: "Untrusted request origin",
    });
    return;
  }

  next();
});

app.use("/api", router);

app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: "Route not found",
  });
});

app.use(errorHandler);

export default app;