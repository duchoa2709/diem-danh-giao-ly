"use client";

import { useEffect, useState } from "react";
import {
  Check,
  KeyRound,
  Pencil,
  Shield,
  Trash2,
  User,
  UserPlus,
  Users,
  X,
} from "lucide-react";

interface AccountItem {
  username: string;
  fullName: string;
  role: "admin" | "glv";
}

interface AdminUsersPanelProps {
  currentUsername: string;
  onFeedback: (fb: { type: "success" | "warning" | "error"; text: string }) => void;
}

export default function AdminUsersPanel({
  currentUsername,
  onFeedback,
}: AdminUsersPanelProps) {
  const [users, setUsers] = useState<AccountItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Form thêm tài khoản mới
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"glv" | "admin">("glv");
  const [creating, setCreating] = useState(false);

  // Sửa inline
  const [editingUsername, setEditingUsername] = useState<string | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editPassword, setEditPassword] = useState("");
  const [editRole, setEditRole] = useState<"glv" | "admin">("glv");

  const loadUsers = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/users", { cache: "no-store" });
      if (res.ok) {
        const data = await res.json();
        setUsers(data.users || []);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadUsers();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    try {
      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password, fullName, role }),
      });
      const data = await res.json();
      if (!res.ok) {
        onFeedback({
          type: "error",
          text: data.error || "Không thể tạo tài khoản mới.",
        });
        return;
      }
      setUsername("");
      setPassword("");
      setFullName("");
      setRole("glv");
      onFeedback({
        type: "success",
        text: `Đã tạo tài khoản "${data.user.username}" (${
          data.user.role === "admin" ? "Quản trị viên" : "Giáo lý viên"
        }).`,
      });
      void loadUsers();
    } catch {
      onFeedback({ type: "error", text: "Lỗi kết nối khi tạo tài khoản." });
    } finally {
      setCreating(false);
    }
  };

  const startEdit = (item: AccountItem) => {
    setEditingUsername(item.username);
    setEditFullName(item.fullName);
    setEditPassword("");
    setEditRole(item.role);
  };

  const handleSaveEdit = async (targetUsername: string) => {
    const res = await fetch("/api/admin/users", {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: targetUsername,
        fullName: editFullName,
        password: editPassword || undefined,
        role: editRole,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      onFeedback({ type: "error", text: data.error || "Lỗi cập nhật tài khoản." });
      return;
    }
    setEditingUsername(null);
    onFeedback({
      type: "success",
      text: `Đã cập nhật tài khoản "${targetUsername}".`,
    });
    void loadUsers();
  };

  const handleDelete = async (targetUsername: string) => {
    const res = await fetch(
      `/api/admin/users?username=${encodeURIComponent(targetUsername)}`,
      { method: "DELETE" }
    );
    const data = await res.json();
    if (!res.ok) {
      onFeedback({ type: "error", text: data.error || "Lỗi xóa tài khoản." });
      return;
    }
    onFeedback({
      type: "success",
      text: `Đã xóa tài khoản "${targetUsername}".`,
    });
    void loadUsers();
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex items-center gap-2">
        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
          <Users className="h-5 w-5" />
        </div>
        <div>
          <h2 className="text-sm font-extrabold text-slate-900">
            Quản lý tài khoản Giáo lý viên
          </h2>
          <p className="text-xs text-slate-500">
            Tài khoản <strong>Giáo lý viên</strong> chỉ được điểm danh &amp; nhập
            điểm, không thể vào phần Cài đặt trang web.
          </p>
        </div>
      </div>

      {/* Form thêm tài khoản mới */}
      <form
        onSubmit={handleCreate}
        className="mb-5 space-y-3 rounded-2xl border border-dashed border-emerald-300 bg-emerald-50/40 p-4"
      >
        <div className="text-xs font-bold uppercase tracking-wide text-emerald-800">
          Thêm tài khoản mới
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <input
            type="text"
            required
            value={fullName}
            onChange={(e) => setFullName(e.target.value)}
            placeholder="Họ tên hiển thị (VD: GLV Maria Lan)"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
          />
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "glv" | "admin")}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-emerald-500 focus:outline-none"
          >
            <option value="glv">Giáo lý viên (Chỉ điểm danh &amp; nhập điểm)</option>
            <option value="admin">Quản trị viên (Toàn quyền cài đặt)</option>
          </select>
          <input
            type="text"
            required
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            placeholder="Tên đăng nhập (VD: glv_lan)"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
          />
          <input
            type="password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Mật khẩu (tối thiểu 4 ký tự)"
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={creating}
          className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-emerald-700 disabled:opacity-60"
        >
          <UserPlus className="h-3.5 w-3.5" />
          {creating ? "Đang tạo..." : "Thêm tài khoản"}
        </button>
      </form>

      {/* Danh sách tài khoản */}
      {loading ? (
        <p className="text-xs text-slate-400">Đang tải danh sách tài khoản...</p>
      ) : (
        <div className="space-y-2">
          {users.map((item) => {
            const isSelf =
              item.username.toLowerCase() === currentUsername.toLowerCase();
            return (
              <div
                key={item.username}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5"
              >
                {editingUsername === item.username ? (
                  <div className="flex flex-1 flex-wrap items-center gap-2">
                    <input
                      type="text"
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      placeholder="Họ tên"
                      className="min-w-[140px] flex-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs"
                    />
                    <div className="relative">
                      <KeyRound className="pointer-events-none absolute left-2 top-1/2 h-3 w-3 -translate-y-1/2 text-slate-400" />
                      <input
                        type="password"
                        value={editPassword}
                        onChange={(e) => setEditPassword(e.target.value)}
                        placeholder="Mật khẩu mới (để trống nếu giữ)"
                        className="w-48 rounded-lg border border-slate-300 bg-white py-1 pl-6 pr-2 text-xs"
                      />
                    </div>
                    {!isSelf && (
                      <select
                        value={editRole}
                        onChange={(e) =>
                          setEditRole(e.target.value as "glv" | "admin")
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                      >
                        <option value="glv">Giáo lý viên</option>
                        <option value="admin">Quản trị viên</option>
                      </select>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSaveEdit(item.username)}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 px-2.5 py-1 text-xs font-bold text-white hover:bg-emerald-700"
                    >
                      <Check className="h-3.5 w-3.5" />
                      Lưu
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingUsername(null)}
                      className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-100"
                    >
                      <X className="h-3.5 w-3.5" />
                      Hủy
                    </button>
                  </div>
                ) : (
                  <>
                    <div className="flex items-center gap-3">
                      <div
                        className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                          item.role === "admin"
                            ? "bg-violet-100 text-violet-700"
                            : "bg-blue-100 text-blue-700"
                        }`}
                      >
                        {item.role === "admin" ? (
                          <Shield className="h-4 w-4" />
                        ) : (
                          <User className="h-4 w-4" />
                        )}
                      </div>
                      <div>
                        <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                          <span>{item.fullName}</span>
                          <span
                            className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                              item.role === "admin"
                                ? "bg-violet-100 text-violet-700"
                                : "bg-blue-100 text-blue-700"
                            }`}
                          >
                            {item.role === "admin" ? "Quản trị viên" : "Giáo lý viên"}
                          </span>
                          {isSelf && (
                            <span className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[10px] font-bold text-emerald-700">
                              Bạn
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500">
                          @{item.username}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => startEdit(item)}
                        className="rounded-lg border border-slate-200 bg-white p-1.5 text-slate-600 hover:bg-slate-100"
                        title="Sửa / Đổi mật khẩu"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      {!isSelf && (
                        <button
                          type="button"
                          onClick={() => void handleDelete(item.username)}
                          className="rounded-lg border border-red-200 bg-white p-1.5 text-red-600 hover:bg-red-50"
                          title="Xóa tài khoản"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
