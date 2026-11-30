import type { Metadata } from "next";

import { AdminPage } from "@/components/admin/admin-gate";
import { ExperimentResults } from "@/components/admin/experiments/experiment-results";
import { parseIdParam } from "@/lib/admin/params";

export const metadata: Metadata = { title: "Experiment results" };

async function Results({ params }: { params: PageProps<"/admin/experiments/[id]">["params"] }) {
  const { id } = await params;
  return <ExperimentResults experimentId={parseIdParam(id)} />;
}

export default function AdminExperimentPage({ params }: PageProps<"/admin/experiments/[id]">) {
  return (
    <AdminPage>
      <Results params={params} />
    </AdminPage>
  );
}
