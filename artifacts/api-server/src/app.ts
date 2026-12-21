import express, {
  type Express,
  type Request,
  type Response,
  type NextFunction,
} from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import pinoHttp from "pino-http";
import { ZodError } from "zod";
import router from "./routes";
import legalRouter from "./routes/legal";
import { logger } from "./lib/logger";
import { createIpRateLimiter } from "./middlewares/rateLimit";
import { requestLogUrl } from "./lib/requestLogUrl";

const app: Express = express();

// Tell Express to trust exactly one hop of reverse-proxy headers.
// Replit's ingress adds one `X-Forwarded-For` entry; trusting a single
// hop lets `req.ip` resolve to the real client IP while preventing a
// client from spoofing the header by injecting its own value.
// Adjust to the actual proxy depth if the deployment topology changes.
app.set("trust proxy", 1);

// Per-IP rate limiting applied to all routes: 100 requests per minute.
// This is the first line of defence against enumeration and brute-force
// attacks on every public and authenticated endpoint.
app.use(createIpRateLimiter({ windowMs: 60_000, max: 100, name: "ip" }));

app.use(
  pinoHttp({
    logger,
    serializers: {
      req(req) {
        return {
          id: req.id,
          method: req.method,
          url: requestLogUrl(req.url),
        };
      },
      res(res) {
        return {
          statusCode: res.statusCode,
        };
      },
    },
  }),
);
app.use(cors());
app.use(cookieParser(process.env["SESSION_SECRET"]));
// Raised limit to comfortably fit base64-encoded profile photos sent
// to POST /api/profiles/me/photo. Default ~100KB rejects most real
// images with 413 before they ever reach route validation. The manual-send
// endpoint parses its larger attachment body after admin authentication.
app.use(express.json({
  limit: "10mb",
  type: (req) => !req.url?.split("?")[0]?.endsWith("/admin/venue-owner/outreach/manual-send"),
}));
app.use(express.urlencoded({ extended: true, limit: "10mb" }));

app.use("/api", router);

// Public legal pages — `/support`, `/privacy`, and `/child-safety` — required by the
// App Store and Play Store. These are mounted at the root (not under
// `/api`) so they show up at clean URLs like https://met.app/support.
app.use(legalRouter);

// JSON error handler so async route exceptions don't escape as HTML.
// Express 5 forwards thrown promises here automatically.
app.use(
  (err: unknown, req: Request, res: Response, _next: NextFunction): void => {
    if (err instanceof ZodError) {
      req.log?.warn({ err }, "validation error");
      res.status(400).json({
        message: "Validation error",
        issues: err.issues,
      });
      return;
    }
    req.log?.error({ err }, "unhandled route error");
    res.status(500).json({ message: "Internal server error" });
  },
);

export default app;
