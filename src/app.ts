import express, { Application } from 'express';
import cors from "cors";
import helmet from 'helmet';
import authRouter from './routes/auth.route';
import { errorHandler } from './middlewares/global/errorHandler';
import { authLimiter } from './middlewares/global/rateLimiter';
import blogRouter from "./routes/blog.route";
import categoryRouter from "./routes/category.route";
import profileRouter from "./routes/profile.route";
import stripeRouter from "./routes/stripe.route";
import adminRouter from "./routes/admin.route";
import { runBlogDigestNow } from "./services/blogDigest.cron";


const app: Application = express();
// so that ratelimiter can work behind a proxy (like in production with Nginx or Heroku) and doesn't block all requests from the same IP address
app.set("trust proxy", 1);


app.use(helmet()); //use helmet for security headers so that 
app.use(cors({
    origin: process.env.FRONTEND_URL,
    credentials: true,
}));
// app.use(express.json());
 
app.use((req, res, next) => {
    if (req.originalUrl === "/api/stripe/webhook") {
        return next(); // skip JSON parsing here — stripe.routes.ts applies raw() itself
    }
    express.json()(req, res, next);
});

app.get("/health", (_req, res) => {
    res.status(200).json({ status: "ok" });
});


// Vercel Cron hits this once a day (replaces the BullMQ worker, which can't run on serverless)
app.get("/api/cron/digest", async (req, res) => {
    if (!process.env.CRON_SECRET || req.headers.authorization !== `Bearer ${process.env.CRON_SECRET}`) {
        return res.status(401).json({ message: "Unauthorized" });
    }
    try {
        res.status(200).json(await runBlogDigestNow());
    } catch (error) {
        console.error("Daily digest failed:", error);
        res.status(500).json({ message: "Digest failed" });
    }
});

app.use("/api/auth", authLimiter, authRouter);
app.use("/api/blog", blogRouter);
app.use("/api/category", categoryRouter);
app.use("/api/profile", profileRouter);
app.use("/api/stripe", stripeRouter);
app.use("/api/admin", adminRouter);

app.use(errorHandler);

export default app;