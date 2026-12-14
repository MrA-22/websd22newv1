import { RequireAuth } from "../../../lib/auth"
import V from "../../../views/KegiatanPanel"

export default function Page() {
  return (
    <RequireAuth roles={["admin"]}>
      <V />
    </RequireAuth>
  )
}
