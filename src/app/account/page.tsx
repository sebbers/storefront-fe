import type { Metadata } from "next";

import { AccountOverview } from "@/components/account/overview";

import { AccountPage } from "./account-page";

export const metadata: Metadata = { title: "Account" };

export default function AccountOverviewPage() {
  return (
    <AccountPage>
      {(user) => <AccountOverview initialUser={user} />}
    </AccountPage>
  );
}
