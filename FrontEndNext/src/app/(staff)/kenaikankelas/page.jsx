import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/KenaikanKelas"

export default function Page() {
  return (
    <RequireAuth roles={["admin"]}>
      <V />
    </RequireAuth>
  )
}
