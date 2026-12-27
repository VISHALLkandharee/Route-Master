import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    // Lets an open tab notice that a newer version is live (lib/app-version.ts).
    NEXT_PUBLIC_APP_VERSION: process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now()),
  },
};

export default nextConfig;
