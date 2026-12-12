import type { NextConfig } from "next";

const dev = process.env.NODE_ENV !== "production";

// Everything the app loads comes from its own origin: fonts are bundled,
// speech audio is served from /api/audio, and photos are previewed as blobs.
const csp = [
  "default-src 'self'",
  // Next.js inlines small boot scripts; dev mode also needs eval for fast refresh.
  // WebAssembly: the in-browser speech detector (public/vad) runs on it.
  `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${dev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "media-src 'self' data: blob:",
  "font-src 'self' data:",
  `connect-src 'self'${dev ? " ws:" : ""}`,
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: csp },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  // The microphone and camera are used by this site only; nothing else.
  { key: "Permissions-Policy", value: "microphone=(self), camera=(self), geolocation=(), payment=(), usb=(), interest-cohort=()" },
  { key: "Cross-Origin-Opener-Policy", value: "same-origin" },
  ...(dev ? [] : [{ key: "Strict-Transport-Security", value: "max-age=63072000; includeSubDomains" }]),
];

const nextConfig: NextConfig = {
  output: "standalone",
  serverExternalPackages: ["twilio"],
  // Supabase's root CA, read at run time to verify the database connection.
  outputFileTracingIncludes: { "/*": ["certs/**/*"] },
  poweredByHeader: false,
  async headers() {
    return [{ source: "/:path*", headers: securityHeaders }];
  },
};

export default nextConfig;
