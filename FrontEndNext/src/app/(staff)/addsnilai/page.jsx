import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/TambahNilai"

export default function Page() {
  return (
    <RequireAuth roles={["guru"]}>
      <V />
    </RequireAuth>
  )
}
