import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/ImportSiswa"

export default function Page() {
  return (
    <RequireAuth roles={["admin"]}>
      <V />
    </RequireAuth>
  )
}
