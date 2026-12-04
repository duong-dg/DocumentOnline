export const imageExtensions = { ".png":"image/png", ".jpg":"image/jpeg", ".jpeg":"image/jpeg", ".webp":"image/webp" };
export const previewImageTypes = new Set(Object.values(imageExtensions));

export async function uploadImage(image, maxBytes=1024 * 1024) {
  if (!(image instanceof File) || !image.size) return {bytes:null,media:null};
  if (image.size > maxBytes) return null;
  const bytes = Buffer.from(await image.arrayBuffer());
  let media;
  if (bytes.subarray(0,8).equals(Buffer.from("89504e470d0a1a0a","hex"))) media = "image/png";
  else if (bytes.subarray(0,3).equals(Buffer.from("ffd8ff","hex"))) media = "image/jpeg";
  else if (bytes.toString("ascii",0,4) === "RIFF" && bytes.toString("ascii",8,12) === "WEBP") media = "image/webp";
  else return null;
  return {bytes,media};
}
