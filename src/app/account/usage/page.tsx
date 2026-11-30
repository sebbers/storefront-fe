import type { Metadata } from "next";

import { UsagePage } from "@/components/account/usage";

import { AccountPage } from "../account-page";

export const metadata: Metadata = { title: "Usage" };

export default function Page() {
  return (
    <AccountPage>
      <UsagePage />
    </AccountPage>
  );
}
