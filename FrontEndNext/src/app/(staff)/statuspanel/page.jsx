import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/StatusPanel"

export default function Page() {
  return (
    <RequireAuth roles={["admin"]}>
      <V />
    </RequireAuth>
  )
}
