import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // The legacy PWA remains at the repository root during the migration.
  // This app is intentionally isolated until parity and data-migration tests pass.
  poweredByHeader: false,
};

export default nextConfig;
