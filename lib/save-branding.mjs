import { audit, transaction } from "./db.mjs";
import { invalid } from "./manage.mjs";

export async function saveBranding(user,form) {
  const name = String(form.get("name") || "").trim();
  if (!name || name.length > 100 || name.includes("\0")) invalid("Tên thương hiệu phải từ 1–100 ký tự.");
  const image = form.get("logo");
  let bytes = null;
  let media = null;
  if (image instanceof File && image.size) {
    if (image.size > 1024 * 1024) invalid("Logo tối đa 1 MB.");
    bytes = Buffer.from(await image.arrayBuffer());
    if (bytes.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex"))) media = "image/png";
    else if (bytes.subarray(0,3).equals(Buffer.from("ffd8ff","hex"))) media = "image/jpeg";
    else if (bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP") media = "image/webp";
    else invalid("Logo phải là ảnh PNG, JPEG hoặc WebP.");
  }
  await transaction(async client => {
    await client.query(`INSERT INTO branding_settings(id,name,logo,media_type) VALUES(true,$1,$2,$3)
      ON CONFLICT(id) DO UPDATE SET name=excluded.name,
      logo=CASE WHEN $4 OR excluded.logo IS NOT NULL THEN excluded.logo ELSE branding_settings.logo END,
      media_type=CASE WHEN $4 OR excluded.logo IS NOT NULL THEN excluded.media_type ELSE branding_settings.media_type END`,
      [name,bytes,media,form.has("remove")]);
    await audit(client,user.id,"branding_update");
  });
  return "/?view=branding&saved=1";
}
