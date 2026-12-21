import { defineConfig } from "@neon/config/v1";

// Login uses better-auth inside the app (src/lib/auth.ts), so Neon Auth is off here.
export default defineConfig({
  aiGateway: true,
  preview: {
    realtime: true,
  },
  branch: (branch) => {
    // Temporary branches delete themselves after 7 days. production and dev stay.
    if (!branch.exists && !branch.isDefault && branch.name !== "dev") {
      return { ttl: "7d" };
    }
    return {};
  },
});
