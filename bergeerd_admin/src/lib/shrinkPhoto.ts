/** Enough for a full-width card on a high-density phone screen. */
const SHORT_SIDE = 1200;

/**
 * Resizes and recompresses a photo in the browser before it is uploaded.
 * Camera photos are several megabytes, and the website shows each one to every
 * visitor. Files that cannot be converted, or would not get smaller, are
 * uploaded unchanged.
 */
export async function shrinkPhoto(file: File): Promise<File> {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type)) return file;
  try {
    const photo = await createImageBitmap(file);
    const scale = Math.min(1, SHORT_SIDE / Math.min(photo.width, photo.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(photo.width * scale);
    canvas.height = Math.round(photo.height * scale);
    const ctx = canvas.getContext("2d")!;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(photo, 0, 0, canvas.width, canvas.height);
    photo.close();

    const encode = (type: string) =>
      new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.85));
    let blob = await encode("image/webp");
    // Safari cannot write WebP and answers with a PNG; a PNG may be transparent.
    if (blob?.type !== "image/webp" && file.type !== "image/png") blob = await encode("image/jpeg");
    if (!blob || blob.size >= file.size) return file;

    const ext = blob.type.split("/")[1].replace("jpeg", "jpg");
    return new File([blob], file.name.replace(/\.\w+$/, "") + `.${ext}`, { type: blob.type });
  } catch {
    return file;
  }
}
