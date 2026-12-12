export const DEFAULT_FIREBASE_PROJECT_ID = "lamsaty-adb36";
export const DEFAULT_SITE_URL = "https://lamsaty.vercel.app";

export function getCanonicalSiteUrl(currentOrigin?: string) {
  const configuredSiteUrl = process.env.NEXT_PUBLIC_SITE_URL;
  if (configuredSiteUrl) {
    const configuredUrl = new URL(configuredSiteUrl);
    if (
      configuredUrl.hostname !== "localhost" &&
      configuredUrl.hostname !== "127.0.0.1"
    ) {
      return configuredUrl.origin;
    }
  }

  if (currentOrigin) {
    const currentUrl = new URL(currentOrigin);
    if (
      currentUrl.hostname === "localhost" ||
      currentUrl.hostname === "127.0.0.1"
    ) {
      return currentUrl.origin;
    }
  }

  return DEFAULT_SITE_URL;
}
