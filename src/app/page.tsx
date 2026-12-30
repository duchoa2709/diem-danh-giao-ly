import ParentPortal from "@/components/ParentPortal";
import { getStorageMode } from "@/lib/db";
import { readSiteSettings } from "@/lib/site-settings";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const storageMode = getStorageMode();
  const siteSettings = await readSiteSettings();

  return (
    <ParentPortal siteSettings={siteSettings} storageMode={storageMode} />
  );
}
