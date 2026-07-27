import type { NextConfig } from "next";
import { initOpenNextCloudflareForDev } from "@opennextjs/cloudflare";

const nextConfig: NextConfig = {
  // Lets a verification build write somewhere other than .next, so it can run
  // without pulling the rug out from under a dev server that's already up:
  //   NEXT_DIST_DIR=.next-verify npx next build
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;

// Makes the D1 binding available to `next dev`, backed by a local SQLite file
// under .wrangler/state — no Cloudflare account needed to develop.
initOpenNextCloudflareForDev();
