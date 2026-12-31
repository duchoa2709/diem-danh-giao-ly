import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { safeParseJson } from "@/lib/security";
import { readSiteSettings } from "@/lib/site-settings";
import { normalizeStudentCode } from "@/lib/student-code";
import type { Student } from "@/types";

export const maxDuration = 60;

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập." }, { status: 401 });
  }
  if (session.role !== "admin") {
    return NextResponse.json(
      { error: "Chỉ Quản trị viên mới có quyền trích xuất học viên từ ảnh." },
      { status: 403 }
    );
  }

  try {
    const body = await safeParseJson<{
      imageDataUrl?: string;
    }>(request);
    if (!body) {
      return NextResponse.json(
        { error: "Dữ liệu JSON không hợp lệ." },
        { status: 400 }
      );
    }

    const imageDataUrl = String(body.imageDataUrl || "").trim();
    if (!imageDataUrl.startsWith("data:image/")) {
      return NextResponse.json(
        { error: "Vui lòng chọn một tệp hình ảnh hợp lệ." },
        { status: 400 }
      );
    }

    const savedSettings = await readSiteSettings();
    const apiKey = (
      process.env.GEMINI_API_KEY ||
      savedSettings.geminiApiKey ||
      ""
    ).trim();
    if (!apiKey) {
      return NextResponse.json(
        {
          error:
            "Chưa cấu hình biến môi trường GEMINI_API_KEY trên máy chủ (.env.local / Vercel Environment Variables).",
        },
        { status: 400 }
      );
    }

    const marker = ";base64,";
    const markerIdx = imageDataUrl.indexOf(marker);
    if (markerIdx === -1) {
      return NextResponse.json(
        { error: "Định dạng ảnh base64 không hợp lệ." },
        { status: 400 }
      );
    }

    const mimeType = imageDataUrl.slice(5, markerIdx).trim(); // bỏ "data:"
    const base64Data = imageDataUrl.slice(markerIdx + marker.length).trim();
    if (!mimeType.startsWith("image/") || !base64Data) {
      return NextResponse.json(
        { error: "Định dạng ảnh base64 không hợp lệ." },
        { status: 400 }
      );
    }

    const prompt = `Bạn là trợ lý trích xuất dữ liệu học viên giáo lý từ hình ảnh (ảnh chụp màn hình TINI, sổ danh sách, hoặc thẻ học viên).
Hãy đọc TẤT CẢ học viên có trong ảnh và trả về DUY NHẤT một mảng JSON hợp lệ (không thêm markdown, không thêm giải thích) theo cấu trúc sau:
[
  {
    "maThe": "Mã số học viên (VD: 2025065)",
    "tenThanh": "Tên thánh (VD: Têrêsa, Giuse, Maria, Phêrô, Gioakim, Vincentê, Đaminh... Nếu không có để trống)",
    "hoTen": "Họ và tên đầy đủ (không lặp lại tên thánh nếu đã tách ra tenThanh)",
    "ngaySinh": "Ngày sinh định dạng DD/MM/YYYY (VD: 20/10/2019, nếu không thấy để trống)",
    "gioiTinh": "Nam" hoặc "Nữ" (nếu trong ảnh có ghi rõ thì lấy theo ảnh; nếu không ghi rõ hãy suy luận chính xác từ tên thánh/tên tiếng Việt, VD: Giuse/Phêrô/Gioakim/Vincentê/Đaminh/Phaolô -> Nam; Maria/Têrêsa/Anna/Matta/Cêcilia -> Nữ; không chắc thì để trống ""),
    "lop": "Tên lớp (VD: ẤU NHI 1B)"
  }
]
Chỉ trả về JSON array thuần túy.`;

    const candidateModels = [
      process.env.GEMINI_MODEL?.trim(),
      "gemini-3.5-flash-lite",
      "gemini-2.5-flash-lite",
      "gemini-2.5-flash",
      "gemini-2.0-flash",
    ].filter(Boolean) as string[];

    let res: Response | null = null;
    let lastErrText = "";
    let lastStatus = 500;

    for (const model of candidateModels) {
      const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
        model
      )}:generateContent?key=${encodeURIComponent(apiKey)}`;

      // Thử tối đa 2 lần nếu gặp 503 tạm thời, sau đó tự động chuyển sang model dự phòng khác
      for (let attempt = 0; attempt < 2; attempt++) {
        res = await fetch(geminiUrl, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [
              {
                parts: [
                  { text: prompt },
                  {
                    inlineData: {
                      mimeType,
                      data: base64Data,
                    },
                  },
                ],
              },
            ],
            generationConfig: {
              temperature: 0.1,
              responseMimeType: "application/json",
            },
          }),
        });

        if (res.ok) break;
        lastStatus = res.status;
        lastErrText = await res.text();

        // Nếu 503 (quá tải tạm thời) ở lần thử 1 -> chờ 1.2s rồi thử lại
        if (res.status === 503 && attempt === 0) {
          await new Promise((r) => setTimeout(r, 1200));
          continue;
        }
        break;
      }

      if (res?.ok) break;

      // Tự động chuyển sang model dự phòng khi gặp 404, 429 hoặc 503
      if (lastStatus === 404 || lastStatus === 429 || lastStatus === 503) {
        continue;
      }
      break;
    }

    if (!res || !res.ok) {
      const friendlyMsg =
        lastStatus === 503
          ? "Máy chủ Gemini AI đang quá tải tạm thời (503). API Key của bạn vẫn hợp lệ — vui lòng bấm Trích xuất tự động lại sau vài giây!"
          : lastStatus === 429
          ? "Đã vượt giới hạn lượt gọi miễn phí tạm thời của Gemini (429). Vui lòng chờ 1 phút rồi thử lại."
          : `Gemini API trả về lỗi (${lastStatus}). Vui lòng kiểm tra lại API Key. Chi tiết: ${lastErrText.slice(
              0,
              220
            )}`;
      return NextResponse.json({ error: friendlyMsg }, { status: 502 });
    }

    const json = await res.json();
    const rawText: string =
      json?.candidates?.[0]?.content?.parts?.[0]?.text || "[]";

    // Làm sạch nếu model có bọc ```json ... ```
    const cleanedText = rawText
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/\s*```$/i, "")
      .trim();

    let parsed: unknown;
    try {
      parsed = JSON.parse(cleanedText);
    } catch {
      return NextResponse.json(
        { error: "AI trả về dữ liệu chưa đúng định dạng JSON. Vui lòng thử lại với ảnh rõ hơn." },
        { status: 422 }
      );
    }

    const items = Array.isArray(parsed) ? parsed : [];
    const students: Student[] = items
      .map((item: Record<string, unknown>) => {
        const rawGender = String(item.gioiTinh || "").trim().toLowerCase();
        const gioiTinh: Student["gioiTinh"] =
          rawGender === "nam"
            ? "Nam"
            : rawGender === "nữ" || rawGender === "nu"
            ? "Nữ"
            : "";
        return {
          maThe: normalizeStudentCode(String(item.maThe || "")),
          tenThanh: String(item.tenThanh || "").trim(),
          hoTen: String(item.hoTen || "").trim(),
          ngaySinh: String(item.ngaySinh || "").trim(),
          gioiTinh,
          lop: String(item.lop || "").trim(),
          sdtPhuHuynh: "",
        };
      })
      .filter((s) => s.maThe || s.hoTen);

    return NextResponse.json({
      ok: true,
      students,
      count: students.length,
    });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : "Lỗi khi trích xuất thông tin từ hình ảnh",
      },
      { status: 500 }
    );
  }
}
