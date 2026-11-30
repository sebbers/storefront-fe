import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { AuditLog } from "@/components/admin/ops/audit";

export const metadata: Metadata = { title: "Audit log" };

export default function AdminAuditLogPage() {
  return (
    <AdminPage>
      <AuditLog />
    </AdminPage>
  );
}
