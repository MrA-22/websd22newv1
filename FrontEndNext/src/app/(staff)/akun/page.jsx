import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/AuthAkun"

export default function Page() {
  return (
    <RequireAuth roles={["admin"]}>
      <V />
    </RequireAuth>
  )
}
