import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/PanelAbsensi"

export default function Page() {
  return (
    <RequireAuth roles={["admin", "guru"]}>
      <V />
    </RequireAuth>
  )
}
