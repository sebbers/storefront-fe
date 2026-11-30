import { Forbidden } from "@/components/admin/admin-gate";

/** What requireAdmin()'s forbidden() renders for a signed-in non-admin under /admin. */
export default function AdminForbidden() {
  return <Forbidden />;
}
