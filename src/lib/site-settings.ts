import fs from "fs/promises";
import fsSync from "fs";
import path from "path";
import { getDataFilePath } from "./data-dir";

function getSiteSettingsPath(): string {
  return getDataFilePath("site-settings.json");
}

export type WelcomeLogoAnimation =
  | "float"
  | "pulse"
  | "zoom"
  | "spin-slow"
  | "bounce";

export type WelcomeTextAnimation =
  | "fade-up"
  | "glow"
  | "slide-in"
  | "typing";

const VALID_LOGO_ANIMS: WelcomeLogoAnimation[] = [
  "float",
  "pulse",
  "zoom",
  "spin-slow",
  "bounce",
];

const VALID_TEXT_ANIMS: WelcomeTextAnimation[] = [
  "fade-up",
  "glow",
  "slide-in",
  "typing",
];

export interface PublicSiteSettings {
  siteName: string;
  siteSubtitle: string;
  logoUrl: string;
  tiniStudentBaseUrl: string;
  welcomeEnabled: boolean;
  welcomeLogoAnimation: WelcomeLogoAnimation;
  welcomeTextAnimation: WelcomeTextAnimation;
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
    welcomeEnabled: true,
    welcomeLogoAnimation: "float",
    welcomeTextAnimation: "fade-up",
    googleAppsScriptUrl: "",
    geminiApiKey: "",
  };
}

export function normalizeLogoAnimation(val: unknown): WelcomeLogoAnimation {
  return VALID_LOGO_ANIMS.includes(val as WelcomeLogoAnimation)
    ? (val as WelcomeLogoAnimation)
    : "float";
}

export function normalizeTextAnimation(val: unknown): WelcomeTextAnimation {
  return VALID_TEXT_ANIMS.includes(val as WelcomeTextAnimation)
    ? (val as WelcomeTextAnimation)
    : "fade-up";
}

export function toPublicSiteSettings(s: SiteSettings): PublicSiteSettings {
  return {
    siteName: s.siteName,
    siteSubtitle: s.siteSubtitle,
    logoUrl: s.logoUrl,
    tiniStudentBaseUrl: s.tiniStudentBaseUrl,
    welcomeEnabled: s.welcomeEnabled,
    welcomeLogoAnimation: s.welcomeLogoAnimation,
    welcomeTextAnimation: s.welcomeTextAnimation,
  };
}

export function readSiteSettingsSync(): SiteSettings {
  const defaults = getDefaultSiteSettings();
  try {
    const raw = fsSync.readFileSync(getSiteSettingsPath(), "utf8");
    const parsed = JSON.parse(raw) as Partial<SiteSettings>;
    return {
      siteName: parsed.siteName?.trim() || defaults.siteName,
      siteSubtitle:
        typeof parsed.siteSubtitle === "string"
          ? parsed.siteSubtitle.trim()
          : defaults.siteSubtitle,
      logoUrl: typeof parsed.logoUrl === "string" ? parsed.logoUrl.trim() : "",
      tiniStudentBaseUrl:
        parsed.tiniStudentBaseUrl?.trim().replace(/\/+$/, "") ||
        defaults.tiniStudentBaseUrl,
      welcomeEnabled:
        typeof parsed.welcomeEnabled === "boolean"
          ? parsed.welcomeEnabled
          : defaults.welcomeEnabled,
      welcomeLogoAnimation: normalizeLogoAnimation(parsed.welcomeLogoAnimation),
      welcomeTextAnimation: normalizeTextAnimation(parsed.welcomeTextAnimation),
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
      const normalizedRemote: Partial<PublicSiteSettings> = {
        siteName: remote.siteName?.trim() || local.siteName,
        siteSubtitle:
          typeof remote.siteSubtitle === "string"
            ? remote.siteSubtitle.trim()
            : local.siteSubtitle,
        logoUrl:
          typeof remote.logoUrl === "string" ? remote.logoUrl : local.logoUrl,
        tiniStudentBaseUrl:
          remote.tiniStudentBaseUrl?.trim().replace(/\/+$/, "") ||
          local.tiniStudentBaseUrl,
        welcomeEnabled:
          typeof remote.welcomeEnabled === "boolean"
            ? remote.welcomeEnabled
            : local.welcomeEnabled,
        welcomeLogoAnimation: normalizeLogoAnimation(
          remote.welcomeLogoAnimation ?? local.welcomeLogoAnimation
        ),
        welcomeTextAnimation: normalizeTextAnimation(
          remote.welcomeTextAnimation ?? local.welcomeTextAnimation
        ),
      };
      remoteSettingsCache = { data: normalizedRemote, at: Date.now() };
      return { ...local, ...normalizedRemote };
    }
  } catch {
    // fallback local
  }

  return local;
}

export async function writeSiteSettings(settings: SiteSettings): Promise<void> {
  const settingsPath = getSiteSettingsPath();
  try {
    await fs.mkdir(path.dirname(settingsPath), { recursive: true });
    await fs.writeFile(
      settingsPath,
      JSON.stringify(settings, null, 2),
      "utf8"
    );
  } catch {
    // ignore read-only fs on serverless
  }

  const publicPart = toPublicSiteSettings(settings);
  remoteSettingsCache = { data: publicPart, at: Date.now() };
  try {
    const { writeRemoteConfig } = await import("./db");
    await writeRemoteConfig("site_settings", publicPart);
  } catch {
    // ignore if local-demo
  }
}
