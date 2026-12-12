import { defineConfig } from "@neon/config/v1";

export default defineConfig({
  preview: {
    buckets: {
      signature: { access: "private" },
    },
  },
});
