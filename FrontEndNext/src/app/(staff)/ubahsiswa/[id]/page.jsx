import { RequireAuth } from "../../../../lib/auth"
import V from "../../../../views/FormSiswa"

export default function Page() {
  return (
    <RequireAuth roles={["admin", "guru"]}>
      <V />
    </RequireAuth>
  )
}
