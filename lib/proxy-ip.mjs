import { timingSafeEqual } from "node:crypto";
import { isIP } from "node:net";

const validToken = token => typeof token === "string" && /^[0-9a-f]{64}$/.test(token);

export function inspectProxyIp(headers) {
  if (process.env.TRUST_PROXY_HEADERS !== "1") return { state:"disabled" };
  const configured = process.env.PROXY_IP_TOKEN;
  if (!validToken(configured)) return { state:"invalid-config" };
  const supplied = headers.get("x-document-proxy-token");
  if (!supplied) return { state:"missing-token" };
  if (!validToken(supplied) || !timingSafeEqual(Buffer.from(configured,"hex"),Buffer.from(supplied,"hex"))) {
    return { state:"token-mismatch" };
  }
  const address = headers.get("x-real-ip")?.trim() || "";
  return isIP(address) ? { state:"ready", address } : { state:"invalid-ip" };
}
