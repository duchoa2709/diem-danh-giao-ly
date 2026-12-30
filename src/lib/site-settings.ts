import fs from "fs/promises";
import fsSync from "fs";
import path from "path";
import { getDataFilePath } from "./data-dir";

const SITE_SETTINGS_PATH = getDataFilePath("site-settings.json");

export interface PublicSiteSettings {
  siteName: string;
  siteSubtitle: string;
  logoUrl: string;
  tiniStudentBaseUrl: string;
}

export interface SiteSettings extends PublicSiteSettings {
  googleAppsScriptUrl: string;
  geminiApiKey: string;
}

export function getDefaultSiteSettings(): SiteSettings {
  return {
    siteName: "Giáo Lý Thiếu Nhi",
    siteSubtitle: "Điểm danh QR & Tra cứu phụ huynh",
    logoUrl: "",
    tiniStudentBaseUrl: "https://tini.thongtinxuanloc.com/hv/thaixuan",
    googleAppsScriptUrl: "",
    geminiApiKey: "",
  };
}

export function toPublicSiteSettings(s: SiteSettings): PublicSiteSettings {
  return {
    siteName: s.siteName,
    siteSubtitle: s.siteSubtitle,
    logoUrl: s.logoUrl,
    tiniStudentBaseUrl: s.tiniStudentBaseUrl,
  };
}

export function readSiteSettingsSync(): SiteSettings {
  const defaults = getDefaultSiteSettings();
  try {
    const raw = fsSync.readFileSync(SITE_SETTINGS_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<SiteSettings>;
    return {
      siteName: parsed.siteName?.trim() || defaults.siteName,
      siteSubtitle: parsed.siteSubtitle?.trim() || defaults.siteSubtitle,
      logoUrl: typeof parsed.logoUrl === "string" ? parsed.logoUrl.trim() : "",
      tiniStudentBaseUrl:
        parsed.tiniStudentBaseUrl?.trim().replace(/\/+$/, "") ||
        defaults.tiniStudentBaseUrl,
      googleAppsScriptUrl:
        typeof parsed.googleAppsScriptUrl === "string"
          ? parsed.googleAppsScriptUrl.trim()
          : "",
      geminiApiKey:
        typeof parsed.geminiApiKey === "string"
          ? parsed.geminiApiKey.trim()
          : "",
    };
  } catch {
    return defaults;
  }
}

export async function readSiteSettings(): Promise<SiteSettings> {
  const defaults = getDefaultSiteSettings();
  try {
    const raw = await fs.readFile(SITE_SETTINGS_PATH, "utf8");
    const parsed = JSON.parse(raw) as Partial<SiteSettings>;
    return {
      siteName: parsed.siteName?.trim() || defaults.siteName,
      siteSubtitle: parsed.siteSubtitle?.trim() || defaults.siteSubtitle,
      logoUrl: typeof parsed.logoUrl === "string" ? parsed.logoUrl.trim() : "",
      tiniStudentBaseUrl:
        parsed.tiniStudentBaseUrl?.trim().replace(/\/+$/, "") ||
        defaults.tiniStudentBaseUrl,
      googleAppsScriptUrl:
        typeof parsed.googleAppsScriptUrl === "string"
          ? parsed.googleAppsScriptUrl.trim()
          : "",
      geminiApiKey:
        typeof parsed.geminiApiKey === "string"
          ? parsed.geminiApiKey.trim()
          : "",
    };
  } catch {
    try {
      await writeSiteSettings(defaults);
    } catch {
      // ignore read-only fs errors on serverless
    }
    return defaults;
  }
}

export async function writeSiteSettings(settings: SiteSettings): Promise<void> {
  await fs.mkdir(path.dirname(SITE_SETTINGS_PATH), { recursive: true });
  await fs.writeFile(
    SITE_SETTINGS_PATH,
    JSON.stringify(settings, null, 2),
    "utf8"
  );
}
