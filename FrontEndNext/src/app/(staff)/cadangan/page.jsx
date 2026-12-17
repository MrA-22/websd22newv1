import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/CadanganPanel"

export default function Page() {
  return (
    <RequireAuth roles={["admin"]}>
      <V />
    </RequireAuth>
  )
}
