import type { Metadata } from "next";

import { OrdersPage } from "@/components/account/orders";

import { AccountPage } from "../account-page";

export const metadata: Metadata = { title: "Orders" };

export default function Page() {
  return (
    <AccountPage>
      <OrdersPage />
    </AccountPage>
  );
}
