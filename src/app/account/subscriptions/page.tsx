import type { Metadata } from "next";

import { SubscriptionsPage } from "@/components/account/subscriptions";

import { AccountPage } from "../account-page";

export const metadata: Metadata = { title: "Subscriptions" };

export default function Page() {
  return (
    <AccountPage>
      <SubscriptionsPage />
    </AccountPage>
  );
}
