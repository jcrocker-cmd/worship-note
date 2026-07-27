import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Defaults are right for this app: no ISR, no image loader, no queue.
export default defineCloudflareConfig();
