import type { Metadata } from "next";

import { RedeemPage } from "@/components/account/redeem";

import { AccountPage } from "../account-page";

export const metadata: Metadata = { title: "Redeem a code" };

export default function Page() {
  return (
    <AccountPage>
      <RedeemPage />
    </AccountPage>
  );
}
