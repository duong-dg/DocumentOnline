import { query } from "../../../lib/db.mjs";

export async function GET() {
  const { rows:[image] } = await query("SELECT logo,media_type FROM branding_settings WHERE id=true AND logo IS NOT NULL");
  if (!image) return new Response(null, {status:404});
  return new Response(image.logo, {headers:{
    "Content-Type":image.media_type, "X-Content-Type-Options":"nosniff", "Cache-Control":"no-store"
  }});
}
