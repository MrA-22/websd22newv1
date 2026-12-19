import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/LanggananPanel"

export default function Page() {
  return (
    <RequireAuth roles={["admin"]}>
      <V />
    </RequireAuth>
  )
}
