import { clerkMiddleware } from "@clerk/nextjs/server";

// Attaches Clerk's session to every request. Pages check auth where they need it
// (app/(app)/layout.tsx), and every Convex function enforces its own rules.
export default clerkMiddleware();

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
    "/(api|trpc)(.*)",
  ],
};
