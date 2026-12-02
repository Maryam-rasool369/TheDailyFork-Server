import { DigestBlog } from "../comman/types";
import { findBlogsPendingDigest, markBlogsNotified } from "../repositories/blog.repository";
import { findVerifiedUsersForDigest } from "../repositories/user.repository";
import { blogDigestTemplate } from "../templates/blog.template";
import { sendEmail } from "./email.service";

const BATCH_SIZE = 10; // stay within SMTP rate limits

// Serverless version of the daily digest: no Redis/BullMQ, emails are sent directly.
// Called by Vercel Cron via GET /api/cron/digest.
export const runBlogDigestNow = async () => {
    const blogs = await findBlogsPendingDigest();
    if (blogs.length === 0) return { blogs: 0, users: 0 };

    const users = await findVerifiedUsersForDigest();
    if (users.length === 0) return { blogs: blogs.length, users: 0 };

    const digestBlogs: DigestBlog[] = blogs.map((blog) => ({
        id: blog.id,
        title: blog.title,
        shortDescription: blog.shortDescription,
        categoryName: blog.category.name,
    }));

    const subject =
        digestBlogs.length === 1
            ? "1 new blog on Scribbly"
            : `${digestBlogs.length} new blogs on Scribbly`;

    for (let i = 0; i < users.length; i += BATCH_SIZE) {
        const batch = users.slice(i, i + BATCH_SIZE);
        await Promise.allSettled(
            batch.map((user) =>
                sendEmail(user.email, subject, blogDigestTemplate(user.firstName, digestBlogs))
            )
        );
    }

    await markBlogsNotified(blogs.map((blog) => blog.id));
    return { blogs: blogs.length, users: users.length };
};
