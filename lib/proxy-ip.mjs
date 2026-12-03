import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

const validToken = token => typeof token === "string" && /^[0-9a-f]{64}$/.test(token);

export function trustedClientIp(headers) {
  const configured = process.env.PROXY_IP_TOKEN;
  const supplied = headers.get("x-document-proxy-token");
  if (process.env.TRUST_PROXY_HEADERS !== "1" || !validToken(configured) || !validToken(supplied)) return null;
  if (!timingSafeEqual(Buffer.from(configured,"hex"),Buffer.from(supplied,"hex"))) return null;
  const address = headers.get("x-real-ip")?.trim() || "";
  return isIP(address) ? address : null;
}
