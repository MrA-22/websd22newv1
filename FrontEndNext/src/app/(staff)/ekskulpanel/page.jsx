import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/EkskulPanel"

export default function Page() {
  return (
    <RequireAuth roles={["admin"]}>
      <V />
    </RequireAuth>
  )
}
