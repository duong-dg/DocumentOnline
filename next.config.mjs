import { fileURLToPath } from "node:url";

export default {
  poweredByHeader: false,
  ...(process.env.DOCUMENT_RELEASE_BUILD === "1" ? {
    output:"standalone",productionBrowserSourceMaps:false,
    turbopack:{root:fileURLToPath(new URL(".",import.meta.url))}
  } : {}),
  async headers() {
    return [{
      source: "/:path*",
      headers: [
        { key: "X-Content-Type-Options", value: "nosniff" },
        { key: "Referrer-Policy", value: "same-origin" }
      ]
    }, {
      // The attachment handler selects its own frame policy after checking file access.
      source: "/((?!api/proposals/[^/]+/attachments/[^/]+(?:/|$)).*)",
      headers: [
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Content-Security-Policy", value: "base-uri 'none'; object-src 'none'; frame-ancestors 'none'; form-action 'self'" }
      ]
    }];
  }
};
