import type { Metadata } from "next";

import { PaymentMethodsPage } from "@/components/account/payment-methods";

import { AccountPage } from "../account-page";

export const metadata: Metadata = { title: "Payment methods" };

export default function Page() {
  return (
    <AccountPage>
      {(user) => <PaymentMethodsPage initialUser={user} />}
    </AccountPage>
  );
}
