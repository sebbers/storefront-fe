"use client";

import { useState } from "react";

import { TaxLookups } from "@/components/admin/tax/tax-lookups";
import { TaxRates } from "@/components/admin/tax/tax-rates";
import { TaxReport } from "@/components/admin/tax/tax-report";
import { PageHeader } from "@/components/ui/page-header";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export function TaxAdmin() {
  const [tab, setTab] = useState<string | number | null>("rates");
  return (
    <>
      <PageHeader title="Tax" description="Rates with effective date ranges, the address lookup cache and the tax report." />
      <Tabs value={tab} onValueChange={setTab}>
        <TabsList>
          <TabsTrigger value="rates">Rates</TabsTrigger>
          <TabsTrigger value="lookups">Lookup cache</TabsTrigger>
          <TabsTrigger value="report">Report</TabsTrigger>
        </TabsList>
        <TabsContent value="rates" className="pt-4">
          <TaxRates />
        </TabsContent>
        <TabsContent value="lookups" className="pt-4">
          <TaxLookups />
        </TabsContent>
        <TabsContent value="report" className="pt-4">
          <TaxReport />
        </TabsContent>
      </Tabs>
    </>
  );
}
