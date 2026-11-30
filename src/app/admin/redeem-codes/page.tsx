import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { RedeemCodes } from "@/components/admin/redeem-codes/redeem-codes";

export const metadata: Metadata = { title: "Redeem codes" };

export default function AdminRedeemCodesPage() {
  return (
    <AdminPage>
      <RedeemCodes />
    </AdminPage>
  );
}
