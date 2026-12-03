import { query } from "./db.mjs";

export async function branding() {
  const { rows:[saved] } = await query("SELECT name,logo IS NOT NULL AS has_logo FROM branding_settings WHERE id=true");
  const name = saved?.name || process.env.BRAND_NAME?.trim().slice(0,100) || "Document Online";
  if (saved?.has_logo) return { name, logo:"/api/brand-logo" };
  try {
    const url = new URL(process.env.BRAND_LOGO_URL || "");
    if (url.protocol === "https:" && !url.username && !url.password) return { name, logo:url.href };
  } catch {}
  return { name, logo:"" };
}
