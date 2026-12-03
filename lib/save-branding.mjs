import { audit, transaction } from "./db.mjs";
import { invalid } from "./manage.mjs";
import { uploadImage } from "./upload-image.mjs";

export async function saveBranding(user,form) {
  const name = String(form.get("name") || "").trim();
  if (!name || name.length > 100 || name.includes("\0")) invalid("Tên thương hiệu phải từ 1–100 ký tự.");
  const image = await uploadImage(form.get("logo"));
  if (!image) invalid("Logo phải là ảnh PNG, JPEG hoặc WebP tối đa 1 MB.");
  const {bytes,media} = image;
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
