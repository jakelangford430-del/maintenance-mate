/** Shared photo and voice-note checks. A rejected file is an error, never a silent skip. */

export const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif"]);
export const PHOTO_MAX_BYTES = 6 * 1024 * 1024;
export const AUDIO_TYPES = new Set([
  "audio/webm", "audio/mp4", "audio/mpeg", "audio/wav", "audio/ogg", "audio/x-m4a", "video/webm",
]);
export const AUDIO_MAX_BYTES = 8 * 1024 * 1024;

function mime(file) {
  return String(file?.type || "").split(";")[0].trim().toLowerCase();
}

export function validatePhoto(file) {
  const name = file?.name ? `“${file.name}”` : "That photo";
  if (!file || !file.size) return { ok: false, message: `${name} was empty. Choose a JPEG, PNG, WebP or HEIC image.` };
  if (!PHOTO_TYPES.has(mime(file))) return { ok: false, message: `${name} isn’t a photo we can use. Choose a JPEG, PNG, WebP or HEIC image.` };
  if (file.size > PHOTO_MAX_BYTES) return { ok: false, message: `${name} is over 6 MB. Choose a smaller photo.` };
  return { ok: true };
}

export function validatePhotoList(files, { maxCount = 6 } = {}) {
  const list = [...(files || [])].filter((file) => file && typeof file !== "string");
  if (list.length > maxCount) {
    return { ok: false, accepted: [], rejected: [{ name: "", message: `You can attach up to ${maxCount} photos.` }] };
  }
  const accepted = [];
  const rejected = [];
  for (const file of list) {
    const result = validatePhoto(file);
    if (result.ok) accepted.push(file);
    else rejected.push({ name: file.name || "", message: result.message });
  }
  if (rejected.length) return { ok: false, accepted, rejected };
  return { ok: true, accepted, rejected };
}

export function validateVoice(file) {
  if (!file || typeof file === "string") return { ok: true };
  const name = file.name ? `“${file.name}”` : "That recording";
  if (!file.size) return { ok: false, message: `${name} was empty. Record it again, or type what is wrong.` };
  if (!AUDIO_TYPES.has(mime(file))) {
    return { ok: false, message: `${name} isn’t a recording we can store. Try again, or type what is wrong.` };
  }
  if (file.size > AUDIO_MAX_BYTES) return { ok: false, message: `${name} is over 8 MB. Record a shorter note, or type what is wrong.` };
  return { ok: true };
}

export function photoError(result) {
  return (result.rejected || []).map((item) => item.message).join(" ");
}
