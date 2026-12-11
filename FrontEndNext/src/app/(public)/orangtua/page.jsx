import { RequireAuth } from "../../../lib/auth"
import OrangTua from "../../../views/OrangTua"

export default function Page() {
  return (
    <RequireAuth roles={["siswa"]} loginPath="/loginorangtua">
      <OrangTua />
    </RequireAuth>
  )
}
