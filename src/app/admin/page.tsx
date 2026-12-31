import AdminPortal from "@/components/AdminPortal";

// BUG-21: Đảm bảo /admin render động để tiêu đề tab (generateMetadata) cập nhật ngay khi đổi tên trang web
export const dynamic = "force-dynamic";

export default function AdminPage() {
  return <AdminPortal />;
}
