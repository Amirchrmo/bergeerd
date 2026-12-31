/**
 * The small copy of an uploaded photo, as on the website: nginx serves it for
 * photos that were uploaded at full size, and the photo itself for the others.
 */
export const smallPhoto = (url: string) => (url.includes("/bergeerd-minio/") ? `${url}?small` : url);
