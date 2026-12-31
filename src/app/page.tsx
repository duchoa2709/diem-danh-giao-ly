import ParentPortal from "@/components/ParentPortal";
import { getStorageMode } from "@/lib/db";
import { readSiteSettings, toPublicSiteSettings } from "@/lib/site-settings";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const storageMode = getStorageMode();
  const siteSettings = await readSiteSettings();

  // BUG-01: Chỉ truyền trường công khai xuống Client Component, tuyệt đối không truyền API Key / Apps Script URL
  return (
    <ParentPortal
      siteSettings={toPublicSiteSettings(siteSettings)}
      storageMode={storageMode}
    />
  );
}
