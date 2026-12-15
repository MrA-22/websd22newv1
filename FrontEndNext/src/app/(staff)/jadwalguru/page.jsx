import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/JadwalGuru"

export default function Page() {
  return (
    <RequireAuth roles={["guru"]}>
      <V />
    </RequireAuth>
  )
}
