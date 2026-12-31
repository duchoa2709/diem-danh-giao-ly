import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import {
  getDefaultSiteSettings,
  normalizeLogoAnimation,
  normalizeTextAnimation,
  readSiteSettings,
  toPublicSiteSettings,
  writeSiteSettings,
} from "@/lib/site-settings";
import { getAppsScriptSecret } from "@/lib/db";
import { safeParseJson } from "@/lib/security";

export async function GET(request: Request) {
  const settings = await readSiteSettings();
  const { searchParams } = new URL(request.url);
  const includeSecrets = searchParams.get("includeSecrets") === "1";

  if (includeSecrets) {
    const session = await getAdminSession();
    if (session?.role === "admin") {
      return NextResponse.json({
        ...settings,
        envStatus: {
          hasEnvGoogleSheets: Boolean(
            process.env.GOOGLE_APPS_SCRIPT_URL?.trim()
          ),
          hasEnvGoogleSheetsApi: Boolean(
            process.env.GOOGLE_SHEET_ID?.trim() &&
              process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() &&
              process.env.GOOGLE_PRIVATE_KEY?.trim()
          ),
          hasEnvGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
          hasEnvAuthSecret: Boolean(process.env.AUTH_SECRET?.trim()),
        },
      });
    }
  }

  // Không trả về API Key / Google Apps Script URL cho người dùng công khai
  return NextResponse.json(toPublicSiteSettings(settings));
}

export async function PUT(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập Admin." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Giáo lý viên không có quyền thay đổi cài đặt trang web." },
      { status: 403 }
    );
  }

  try {
    const body = await safeParseJson<{
      siteName?: string;
      siteSubtitle?: string;
      logoUrl?: string;
      tiniStudentBaseUrl?: string;
      welcomeEnabled?: boolean;
      welcomeLogoAnimation?: string;
      welcomeTextAnimation?: string;
      googleAppsScriptUrl?: string;
      geminiApiKey?: string;
      testConnections?: boolean;
      reset?: boolean;
    }>(request);
    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }

    if (body.reset) {
      const current = await readSiteSettings();
      const defaults = getDefaultSiteSettings();
      // Chỉ reset tên/logo, giữ nguyên các key API đã nhập
      const next = {
        ...defaults,
        tiniStudentBaseUrl: current.tiniStudentBaseUrl,
        googleAppsScriptUrl: current.googleAppsScriptUrl,
        geminiApiKey: current.geminiApiKey,
      };
      await writeSiteSettings(next);
      return NextResponse.json({ ok: true, settings: next });
    }

    const current = await readSiteSettings();
    const siteName =
      typeof body.siteName === "string" && body.siteName.trim()
        ? body.siteName.trim().slice(0, 100)
        : current.siteName;
    const siteSubtitle =
      typeof body.siteSubtitle === "string"
        ? body.siteSubtitle.trim().slice(0, 140)
        : current.siteSubtitle;
    const logoUrl =
      typeof body.logoUrl === "string" ? body.logoUrl.trim() : current.logoUrl;
    const tiniStudentBaseUrl =
      typeof body.tiniStudentBaseUrl === "string" &&
      body.tiniStudentBaseUrl.trim()
        ? body.tiniStudentBaseUrl.trim().replace(/\/+$/, "")
        : current.tiniStudentBaseUrl;
    const welcomeEnabled =
      typeof body.welcomeEnabled === "boolean"
        ? body.welcomeEnabled
        : current.welcomeEnabled;
    const welcomeLogoAnimation =
      body.welcomeLogoAnimation !== undefined
        ? normalizeLogoAnimation(body.welcomeLogoAnimation)
        : current.welcomeLogoAnimation;
    const welcomeTextAnimation =
      body.welcomeTextAnimation !== undefined
        ? normalizeTextAnimation(body.welcomeTextAnimation)
        : current.welcomeTextAnimation;
    const googleAppsScriptUrl =
      typeof body.googleAppsScriptUrl === "string"
        ? body.googleAppsScriptUrl.trim()
        : current.googleAppsScriptUrl;
    const geminiApiKey =
      typeof body.geminiApiKey === "string"
        ? body.geminiApiKey.trim()
        : current.geminiApiKey;

    if (logoUrl.length > 2_800_000) {
      return NextResponse.json(
        { error: "Ảnh logo quá lớn. Vui lòng chọn ảnh dưới 1.5MB." },
        { status: 400 }
      );
    }

    const updated = {
      siteName,
      siteSubtitle,
      logoUrl,
      tiniStudentBaseUrl,
      welcomeEnabled,
      welcomeLogoAnimation,
      welcomeTextAnimation,
      googleAppsScriptUrl,
      geminiApiKey,
    };
    await writeSiteSettings(updated);

    // Tự động kiểm tra kết nối trực tiếp khi lưu cấu hình Google Sheets / Gemini
    const checks: {
      googleSheets?: { ok: boolean; message: string };
      gemini?: { ok: boolean; message: string };
    } = {};

    const effectiveSheetsUrl =
      process.env.GOOGLE_APPS_SCRIPT_URL?.trim() || googleAppsScriptUrl;
    const effectiveGeminiKey =
      process.env.GEMINI_API_KEY?.trim() || geminiApiKey;

    if (
      body.testConnections ||
      typeof body.googleAppsScriptUrl === "string"
    ) {
      if (!effectiveSheetsUrl) {
        checks.googleSheets = {
          ok: true,
          message: "Đang chạy chế độ Demo Local (chưa đặt GOOGLE_APPS_SCRIPT_URL).",
        };
      } else {
        try {
          const testRes = await fetch(effectiveSheetsUrl, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              action: "getAll",
              secret: getAppsScriptSecret(),
            }),
            cache: "no-store",
          });
          const text = await testRes.text();
          if (!testRes.ok) {
            checks.googleSheets = {
              ok: false,
              message: `Google Trang tính trả về lỗi HTTP ${testRes.status}. Kiểm tra lại link triển khai.`,
            };
          } else {
            try {
              const json = JSON.parse(text) as {
                ok?: boolean;
                data?: { students?: unknown[]; admins?: unknown[] };
                error?: string;
              };
              if (json.ok && json.data) {
                const stCount = Array.isArray(json.data.students)
                  ? json.data.students.length
                  : 0;
                const admCount = Array.isArray(json.data.admins)
                  ? json.data.admins.length
                  : 0;
                checks.googleSheets = {
                  ok: true,
                  message: `Kết nối Google Trang tính thành công! (${stCount} thiếu nhi, ${admCount} tài khoản)`,
                };
              } else {
                checks.googleSheets = {
                  ok: false,
                  message: `Apps Script báo lỗi: ${
                    json.error || "Chưa chạy hàm setupSheets() để tạo các sheet."
                  }`,
                };
              }
            } catch {
              checks.googleSheets = {
                ok: false,
                message:
                  'Không đọc được JSON từ Google Sheets. Hãy đảm bảo khi Deploy bạn chọn Ai có quyền truy cập: "Bất kỳ ai (Anyone)".',
              };
            }
          }
        } catch (err) {
          checks.googleSheets = {
            ok: false,
            message: `Không thể kết nối tới link Google Sheets: ${
              err instanceof Error ? err.message : "Lỗi mạng"
            }`,
          };
        }
      }
    }

    if (
      (body.testConnections || typeof body.geminiApiKey === "string") &&
      effectiveGeminiKey
    ) {
      try {
        const gRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(
            effectiveGeminiKey
          )}`,
          { cache: "no-store" }
        );
        if (gRes.ok) {
          checks.gemini = {
            ok: true,
            message: "Gemini API Key hợp lệ và sẵn sàng đọc ảnh!",
          };
        } else {
          checks.gemini = {
            ok: false,
            message: `Gemini API Key chưa hợp lệ (HTTP ${gRes.status}). Vui lòng kiểm tra lại key.`,
          };
        }
      } catch {
        checks.gemini = {
          ok: false,
          message: "Không thể kiểm tra Gemini API Key do lỗi mạng.",
        };
      }
    }

    return NextResponse.json({ ok: true, settings: updated, checks });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu cài đặt trang web" },
      { status: 500 }
    );
  }
}
