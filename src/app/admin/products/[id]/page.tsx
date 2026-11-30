import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { ProductEditor } from "@/components/admin/products/product-editor";
import { parseIdParam } from "@/lib/admin/params";

export const metadata: Metadata = { title: "Product" };

async function Editor({ params }: { params: PageProps<"/admin/products/[id]">["params"] }) {
  const { id } = await params;
  return <ProductEditor productId={parseIdParam(id)} />;
}

export default function AdminProductPage({ params }: PageProps<"/admin/products/[id]">) {
  return (
    <AdminPage>
      <Editor params={params} />
    </AdminPage>
  );
}
