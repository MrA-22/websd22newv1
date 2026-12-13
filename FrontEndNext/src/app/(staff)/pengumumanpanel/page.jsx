import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/PengumumanPanel"

export default function Page() {
  return (
    <RequireAuth roles={["admin"]}>
      <V />
    </RequireAuth>
  )
}
