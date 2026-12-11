import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/GuruHome"

export default function Page() {
  return (
    <RequireAuth roles={["guru"]}>
      <V />
    </RequireAuth>
  )
}
