import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/ProfilPanel"

export default function Page() {
  return (
    <RequireAuth roles={["admin"]}>
      <V />
    </RequireAuth>
  )
}
