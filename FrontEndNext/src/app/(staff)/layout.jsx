import AdminLayout from "../../components/layout/AdminLayout"
import { RequireAuth } from "../../lib/auth"

export const metadata = { robots: { index: false, follow: false } }

// Satu kerangka (sidebar + burger) untuk seluruh halaman admin & guru
export default function StaffLayout({ children }) {
  return (
    <RequireAuth roles={["admin", "guru"]}>
      <AdminLayout>{children}</AdminLayout>
    </RequireAuth>
  )
}
