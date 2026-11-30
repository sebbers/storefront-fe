import type { Metadata } from "next";

import { OrderDetailPage } from "@/components/account/order-detail";
import { DetailSkeleton } from "@/components/account/detail-skeleton";

import { AccountPage } from "../../account-page";

export async function generateMetadata({ params }: PageProps<"/account/orders/[number]">): Promise<Metadata> {
  const { number } = await params;
  return { title: `Order ${decodeURIComponent(number)}` };
}

export default function OrderPage({ params }: PageProps<"/account/orders/[number]">) {
  return (
    <AccountPage fallback={<DetailSkeleton />}>
      <Order params={params} />
    </AccountPage>
  );
}

async function Order({ params }: { params: PageProps<"/account/orders/[number]">["params"] }) {
  const { number } = await params;
  return <OrderDetailPage number={decodeURIComponent(number)} />;
}
