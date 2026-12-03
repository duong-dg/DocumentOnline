export function branding() {
  const name = process.env.BRAND_NAME?.trim().slice(0, 100) || "Document Online";
  let logo = "";
  try {
    const url = new URL(process.env.BRAND_LOGO_URL || "");
    if (url.protocol === "https:" && !url.username && !url.password) logo = url.href;
  } catch {
    // Use the default mark when a logo URL is absent or invalid.
  }
  return { name, logo };
}
