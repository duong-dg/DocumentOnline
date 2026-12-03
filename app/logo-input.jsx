"use client";

import { useId, useState } from "react";

const limit = 1024 * 1024;
const imageTypes = new Set(["image/png", "image/jpeg", "image/webp"]);

async function optimize(file) {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await image.decode();
    const longest = Math.max(image.naturalWidth, image.naturalHeight);
    if (file.size <= limit && longest <= 1024) return file;
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    for (const bound of [1024, 768, 512, 384]) {
      const scale = Math.min(1, bound / longest);
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/webp", .9));
      if (blob && imageTypes.has(blob.type) && blob.size <= limit) {
        const extension = blob.type === "image/webp" ? "webp" : blob.type === "image/png" ? "png" : "jpg";
        return new File([blob], "logo." + extension, { type: blob.type });
      }
    }
    throw new Error("Cannot resize image");
  } finally {
    URL.revokeObjectURL(url);
  }
}

export default function LogoInput({name="logo",label="Logo mới"}) {
  const [message, setMessage] = useState("");
  const help = useId();

  async function select(event) {
    const input = event.currentTarget;
    const file = input.files[0];
    const reject = message => {
      input.value = "";
      input.setCustomValidity("");
      setMessage(message);
    };
    input.setCustomValidity("");
    setMessage("");
    if (!file) return;
    if (!imageTypes.has(file.type) || file.size > 25 * limit) {
      reject("Chọn ảnh PNG, JPEG hoặc WebP tối đa 25 MB.");
      return;
    }
    input.setCustomValidity("Vui lòng đợi ảnh xử lý xong.");
    setMessage("Đang xử lý ảnh…");
    try {
      const result = await optimize(file);
      if (input.files[0] !== file) return;
      if (result !== file) {
        const transfer = new DataTransfer();
        transfer.items.add(result);
        input.files = transfer.files;
      }
      input.setCustomValidity("");
      setMessage(result === file ? "Logo đã sẵn sàng." : `Đã tối ưu logo còn ${Math.ceil(result.size / 1024)} KB.`);
    } catch {
      if (input.files[0] === file) reject("Không thể xử lý ảnh này. Hãy thử tệp PNG, JPEG hoặc WebP khác.");
    }
  }

  return <div>
    <label>{label}<input type="file" name={name} accept="image/png,image/jpeg,image/webp" aria-describedby={help} onChange={select} /></label>
    <p id={help} className="muted" role="status">{message || "Ảnh lớn sẽ tự được thu nhỏ trước khi tải lên."}</p>
  </div>;
}
