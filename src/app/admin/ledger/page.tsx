import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { LedgerAdmin } from "@/components/admin/ledger/ledger-page";

export const metadata: Metadata = { title: "Ledger" };

export default function AdminLedgerPage() {
  return (
    <AdminPage>
      <LedgerAdmin />
    </AdminPage>
  );
}
