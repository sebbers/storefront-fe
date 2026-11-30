import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { AdminDashboard } from "@/components/admin/dashboard";

export const metadata: Metadata = { title: "Dashboard" };

export default function AdminDashboardPage() {
  // Every protected page checks the session itself; the layout alone misses client navigation.
  return (
    <AdminPage>
      <AdminDashboard />
    </AdminPage>
  );
}
