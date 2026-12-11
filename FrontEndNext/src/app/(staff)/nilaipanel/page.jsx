import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/PanelNilai"

export default function Page() {
  return (
    <RequireAuth roles={["admin"]}>
      <V />
    </RequireAuth>
  )
}
