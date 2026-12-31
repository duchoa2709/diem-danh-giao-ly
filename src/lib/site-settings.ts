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

let remoteSettingsCache: { data: Partial<PublicSiteSettings>; at: number } | null =
  null;

export async function readSiteSettings(): Promise<SiteSettings> {
  const local = readSiteSettingsSync();

  // BUG-03: Nếu đã kết nối Google Apps Script, ưu tiên đọc cấu hình công khai (Tên/Logo/Link TINI) từ sheet CauHinh
  try {
    if (
      remoteSettingsCache &&
      Date.now() - remoteSettingsCache.at < 15_000
    ) {
      return { ...local, ...remoteSettingsCache.data };
    }
    const { readRemoteConfig } = await import("./db");
    const remote = await readRemoteConfig<Partial<PublicSiteSettings>>(
      "site_settings"
    );
    if (remote) {
      remoteSettingsCache = { data: remote, at: Date.now() };
      return {
        ...local,
        siteName: remote.siteName?.trim() || local.siteName,
        siteSubtitle: remote.siteSubtitle?.trim() || local.siteSubtitle,
        logoUrl: typeof remote.logoUrl === "string" ? remote.logoUrl : local.logoUrl,
        tiniStudentBaseUrl:
          remote.tiniStudentBaseUrl?.trim().replace(/\/+$/, "") ||
          local.tiniStudentBaseUrl,
      };
    }
  } catch {
    // fallback local
  }

  return local;
}

export async function writeSiteSettings(settings: SiteSettings): Promise<void> {
  try {
    await fs.mkdir(path.dirname(SITE_SETTINGS_PATH), { recursive: true });
    await fs.writeFile(
      SITE_SETTINGS_PATH,
      JSON.stringify(settings, null, 2),
      "utf8"
    );
  } catch {
    // ignore read-only fs on serverless
  }

  // BUG-03: Đồng bộ phần cấu hình không bí mật (Tên/Logo/Link TINI) lên sheet CauHinh (KHÔNG lưu API Key lên sheet)
  const publicPart = toPublicSiteSettings(settings);
  remoteSettingsCache = { data: publicPart, at: Date.now() };
  try {
    const { writeRemoteConfig } = await import("./db");
    await writeRemoteConfig("site_settings", publicPart);
  } catch {
    // ignore if local-demo
  }
}
