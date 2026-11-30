import type { Metadata } from "next";

import { SettingsPage } from "@/components/account/settings";

import { AccountPage } from "../account-page";

export const metadata: Metadata = { title: "Settings" };

export default function Page() {
  return (
    <AccountPage>
      {(user) => <SettingsPage initialUser={user} />}
    </AccountPage>
  );
}
