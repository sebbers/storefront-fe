"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

import { ConfirmAction } from "@/components/admin/confirm-action";
import { adminKeys } from "@/lib/admin/keys";
import { api, type Schema } from "@/lib/api";
import { unwrap } from "@/lib/errors";

/** Start (draft), stop (running) and delete (draft) an experiment, each behind a confirmation. */
export function ExperimentActions({ experiment: e, afterDelete }: { experiment: Schema<"Experiment">; afterDelete?: string }) {
  const queryClient = useQueryClient();
  const router = useRouter();
  const refresh = () => queryClient.invalidateQueries({ queryKey: adminKeys.experiments.all });
  return (
    <>
      {e.status === "draft" ? (
        <ConfirmAction
          trigger="Start"
          triggerLabel={`Start ${e.key}`}
          title={`Start ${e.key}?`}
          description="Visitors start being assigned to variants. Variants and weights can't change once it's running."
          confirmLabel="Start experiment"
          onConfirm={async () => {
            unwrap(await api.POST("/api/v1/admin/experiments/{experiment_id}/start", { params: { path: { experiment_id: e.id } } }));
            await refresh();
            toast.success(`${e.key} is running`);
          }}
        />
      ) : null}
      {e.status === "running" ? (
        <ConfirmAction
          trigger="Stop"
          triggerLabel={`Stop ${e.key}`}
          title={`Stop ${e.key}?`}
          description="Everyone sees the control from now on. Results stay available. A stopped experiment can't be restarted."
          confirmLabel="Stop experiment"
          destructive
          onConfirm={async () => {
            unwrap(await api.POST("/api/v1/admin/experiments/{experiment_id}/stop", { params: { path: { experiment_id: e.id } } }));
            await refresh();
            toast.success(`${e.key} stopped`);
          }}
        />
      ) : null}
      {e.status === "draft" ? (
        <ConfirmAction
          trigger="Delete"
          triggerVariant="ghost"
          triggerLabel={`Delete ${e.key}`}
          title={`Delete ${e.key}?`}
          description="The draft is removed. This can't be undone."
          confirmLabel="Delete draft"
          destructive
          onConfirm={async () => {
            unwrap(await api.DELETE("/api/v1/admin/experiments/{experiment_id}", { params: { path: { experiment_id: e.id } } }));
            await refresh();
            toast.success(`${e.key} deleted`);
            if (afterDelete) router.push(afterDelete);
          }}
        />
      ) : null}
    </>
  );
}
