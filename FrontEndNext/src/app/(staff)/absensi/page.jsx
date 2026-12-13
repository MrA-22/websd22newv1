import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/Absensi"

export default function Page() {
  return (
    <RequireAuth roles={["admin", "guru"]}>
      <V />
    </RequireAuth>
  )
}
