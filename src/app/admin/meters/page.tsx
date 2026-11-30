import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { MetersList } from "@/components/admin/meters/meters-list";

export const metadata: Metadata = { title: "Meters" };

export default function AdminMetersPage() {
  return (
    <AdminPage>
      <MetersList />
    </AdminPage>
  );
}
