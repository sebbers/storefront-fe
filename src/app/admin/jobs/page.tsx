import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { JobsAdmin } from "@/components/admin/ops/jobs";

export const metadata: Metadata = { title: "Jobs" };

export default function AdminJobsAdminPage() {
  return (
    <AdminPage>
      <JobsAdmin />
    </AdminPage>
  );
}
