import type { NextConfig } from "next";
import { MAX_MULTIPART_BYTES } from "./lib/nomination";

const nextConfig: NextConfig = {
  experimental: {
    serverActions: { bodySizeLimit: MAX_MULTIPART_BYTES },
  },
};

export default nextConfig;
