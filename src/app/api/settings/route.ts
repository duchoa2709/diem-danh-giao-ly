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
import {
  callAppsScript,
  getAppsScriptSecret,
  getConfiguredAppsScriptUrl,
  getStorageMode,
} from "@/lib/db";
import {
  isSafeHttpUrl,
  normalizeAndValidateLogoUrl,
  safeParseJson,
} from "@/lib/security";

function buildEnvStatus() {
  return {
    hasEnvGoogleSheets: Boolean(
      process.env.GOOGLE_APPS_SCRIPT_URL?.trim() ||
        getConfiguredAppsScriptUrl()
    ),
    hasEnvGoogleSheetsApi: Boolean(
      process.env.GOOGLE_SHEET_ID?.trim() &&
        process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() &&
        process.env.GOOGLE_PRIVATE_KEY?.trim()
    ),
    hasEnvGeminiKey: Boolean(process.env.GEMINI_API_KEY?.trim()),
    hasEnvAuthSecret: Boolean(process.env.AUTH_SECRET?.trim()),
  };
}

export async function GET(request: Request) {
  const settings = await readSiteSettings();
  const publicSettings = toPublicSiteSettings(settings);
  const { searchParams } = new URL(request.url);
  const includeSecrets = searchParams.get("includeSecrets") === "1";

  if (includeSecrets) {
    const session = await getAdminSession();
    if (session?.role === "admin") {
      // Không bao giờ trả về chuỗi khóa API thô ra response JSON
      return NextResponse.json({
        ...publicSettings,
        envStatus: buildEnvStatus(),
      });
    }
  }

  return NextResponse.json(publicSettings);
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
      testConnections?: boolean;
      formatSheets?: boolean;
      reset?: boolean;
    }>(request);
    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }

    if (body.formatSheets) {
      if (getStorageMode() !== "google-apps-script") {
        return NextResponse.json(
          {
            error:
              "Chức năng chuẩn hóa giao diện in chỉ hoạt động khi đã kết nối Google Apps Script (GOOGLE_APPS_SCRIPT_URL).",
          },
          { status: 400 }
        );
      }
      try {
        await callAppsScript("formatSheets");
        return NextResponse.json({
          ok: true,
          message:
            "Đã thiết kế & chuẩn hóa giao diện in A4 cho toàn bộ Google Trang tính (bao gồm 2 trang mẫu in In_DanhSachLop & In_BangTongHop)!",
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : "";
        if (msg.includes("Action không hợp lệ")) {
          return NextResponse.json(
            {
              error:
                "Bản Apps Script trên Google Sheets chưa cập nhật code mới. Hãy dán lại file Code.gs và chọn Triển khai -> Quản lý bản triển khai -> Phiên bản mới.",
            },
            { status: 400 }
          );
        }
        return NextResponse.json(
          {
            error: msg || "Không thể chuẩn hóa giao diện Google Trang tính.",
          },
          { status: 500 }
        );
      }
    }

    if (body.reset) {
      const current = await readSiteSettings();
      const defaults = getDefaultSiteSettings();
      const next = {
        ...defaults,
        tiniStudentBaseUrl: current.tiniStudentBaseUrl,
        googleAppsScriptUrl: current.googleAppsScriptUrl,
        geminiApiKey: current.geminiApiKey,
      };
      await writeSiteSettings(next);
      return NextResponse.json({
        ok: true,
        settings: {
          ...toPublicSiteSettings(next),
          envStatus: buildEnvStatus(),
        },
      });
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

    let logoUrl = current.logoUrl;
    if (typeof body.logoUrl === "string") {
      const logoCheck = normalizeAndValidateLogoUrl(body.logoUrl);
      if (!logoCheck.ok) {
        return NextResponse.json({ error: logoCheck.error }, { status: 400 });
      }
      logoUrl = logoCheck.value;
    }

    let tiniStudentBaseUrl = current.tiniStudentBaseUrl;
    if (
      typeof body.tiniStudentBaseUrl === "string" &&
      body.tiniStudentBaseUrl.trim()
    ) {
      const candidateUrl = body.tiniStudentBaseUrl.trim().replace(/\/+$/, "");
      if (!isSafeHttpUrl(candidateUrl)) {
        return NextResponse.json(
          {
            error:
              "Đường link kiểm tra đi lễ phải bắt đầu bằng https:// hoặc http:// hợp lệ.",
          },
          { status: 400 }
        );
      }
      tiniStudentBaseUrl = candidateUrl;
    }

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

    if (logoUrl.length > 2_800_000) {
      return NextResponse.json(
        { error: "Ảnh logo quá lớn. Vui lòng chọn ảnh dưới 1.5MB." },
        { status: 400 }
      );
    }

    // Chỉ dùng khóa API từ Environment Variables (hoặc giá trị local cũ nếu có), không nhận URL/Key qua HTTP body để chống SSRF
    const updated = {
      siteName,
      siteSubtitle,
      logoUrl,
      tiniStudentBaseUrl,
      welcomeEnabled,
      welcomeLogoAnimation,
      welcomeTextAnimation,
      googleAppsScriptUrl: current.googleAppsScriptUrl,
      geminiApiKey: current.geminiApiKey,
    };
    await writeSiteSettings(updated);

    const checks: {
      googleSheets?: { ok: boolean; message: string };
      gemini?: { ok: boolean; message: string };
    } = {};

    const effectiveSheetsUrl = getConfiguredAppsScriptUrl();
    const effectiveGeminiKey =
      process.env.GEMINI_API_KEY?.trim() || current.geminiApiKey;

    if (body.testConnections) {
      if (!effectiveSheetsUrl) {
        checks.googleSheets = {
          ok: true,
          message:
            "Đang chạy chế độ Demo Local (chưa đặt GOOGLE_APPS_SCRIPT_URL).",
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
                    json.error ||
                    "Chưa chạy hàm setupSheets() để tạo các sheet."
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

      if (effectiveGeminiKey) {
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
    }

    return NextResponse.json({
      ok: true,
      settings: {
        ...toPublicSiteSettings(updated),
        envStatus: buildEnvStatus(),
      },
      checks,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi lưu cài đặt trang web" },
      { status: 500 }
    );
  }
}
