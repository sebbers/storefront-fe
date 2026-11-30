import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { ExperimentsList } from "@/components/admin/experiments/experiments-list";

export const metadata: Metadata = { title: "Experiments" };

export default function AdminExperimentsPage() {
  return (
    <AdminPage>
      <ExperimentsList />
    </AdminPage>
  );
}
