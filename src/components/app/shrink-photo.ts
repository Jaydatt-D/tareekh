// Phone photos are often 4–10 MB: slow on a weak connection, and more than some
// hosts accept in one request. A court paper stays readable at 2000 px.

const MAX_SIDE = 2000;
const SMALL_ENOUGH = 1_000_000;

/** The photo's width and height, read without decoding every pixel. */
async function sizeOf(file: File): Promise<{ width: number; height: number } | null> {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error("unreadable image"));
      img.src = url;
    });
    return img.naturalWidth && img.naturalHeight ? { width: img.naturalWidth, height: img.naturalHeight } : null;
  } catch {
    return null;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/**
 * Decoded straight at the size it will be sent at: a 50-megapixel photo
 * decoded whole can run a low-memory phone out of memory. Only the width is
 * given, so the browser keeps the shape (whichever way the photo is turned).
 */
async function decode(file: File): Promise<ImageBitmap> {
  const size = await sizeOf(file);
  const longest = size ? Math.max(size.width, size.height) : 0;
  if (size && longest > MAX_SIDE) {
    try {
      return await createImageBitmap(file, { resizeWidth: Math.round((size.width * MAX_SIDE) / longest), resizeQuality: "high" });
    } catch {
      // Older browsers without resize options: decode whole, as before.
    }
  }
  return createImageBitmap(file);
}

export async function shrinkPhoto(file: File): Promise<File> {
  if (file.size <= SMALL_ENOUGH && file.type === "image/jpeg") return file;
  try {
    const bitmap = await decode(file);
    const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.fillStyle = "#fff"; // JPEG has no transparency
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    return blob ? new File([blob], "notice.jpg", { type: "image/jpeg" }) : file;
  } catch {
    return file; // a format this browser cannot open: let the server decide
  }
}
