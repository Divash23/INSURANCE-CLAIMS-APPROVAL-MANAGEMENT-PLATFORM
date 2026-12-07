"use client";

import { Download } from "lucide-react";
import { Button, Card, CardHeader, EmptyState, Table, Td, Th } from "@/components/ui";
import { money, titleCase } from "@/lib/format";
import { formatHours } from "./chart-kit";
import type { ProductReportRow } from "./types";

const CSV_HEADERS = ["Product", "Type", "Claims", "Approved", "Rejected", "Approval rate (%)", "Requested", "Approved amount", "Avg requested", "Avg processing (h)"];

function csvCell(value: string | number | null): string {
  if (value === null) return "";
  const s = String(value);
  // Quote when needed and neutralise spreadsheet formula injection.
  const safe = /^[=+\-@]/.test(s) ? `'${s}` : s;
  return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe;
}

export function downloadProductCsv(rows: ProductReportRow[], filename: string) {
  const lines = [
    CSV_HEADERS.join(","),
    ...rows.map((r) =>
      [r.name ?? "Unknown", r.type ?? "", r.total, r.approved, r.rejected, r.approvalRate, r.requested, r.approvedAmount, r.avgRequested, r.avgProcessingHours].map(csvCell).join(","),
    ),
  ];
  const blob = new Blob([`﻿${lines.join("\n")}`], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function ProductReportTable({ rows, currency, csvName }: { rows: ProductReportRow[]; currency: string; csvName: string }) {
  return (
    <Card>
      <CardHeader
        title="By product"
        description="All claims in range, grouped by insurance product"
        actions={
          <Button variant="secondary" size="sm" disabled={!rows.length} onClick={() => downloadProductCsv(rows, csvName)}>
            <Download className="h-3.5 w-3.5" /> Download CSV
          </Button>
        }
      />
      {rows.length === 0 ? (
        <EmptyState title="No claims in range" description="Adjust the filters to see product-level figures." />
      ) : (
        <Table>
          <thead>
            <tr>
              <Th>Product</Th>
              <Th className="text-right">Claims</Th>
              <Th className="text-right">Approved</Th>
              <Th className="text-right">Rejected</Th>
              <Th className="text-right">Approval rate</Th>
              <Th className="text-right">Requested</Th>
              <Th className="text-right">Approved amt.</Th>
              <Th className="text-right">Avg. claim</Th>
              <Th className="text-right">Avg. processing</Th>
            </tr>
          </thead>
          <tbody className="tabular">
            {rows.map((r) => (
              <tr key={`${r.productId}`}>
                <Td className="whitespace-nowrap">
                  <p className="font-medium">{r.name ?? "Unknown product"}</p>
                  {r.type && <p className="text-xs text-muted">{titleCase(r.type)}</p>}
                </Td>
                <Td className="text-right">{r.total}</Td>
                <Td className="text-right">{r.approved}</Td>
                <Td className="text-right">{r.rejected}</Td>
                <Td className="text-right">{r.approvalRate === null ? "—" : `${r.approvalRate}%`}</Td>
                <Td className="whitespace-nowrap text-right">{money(r.requested, currency)}</Td>
                <Td className="whitespace-nowrap text-right">{money(r.approvedAmount, currency)}</Td>
                <Td className="whitespace-nowrap text-right">{money(r.avgRequested, currency)}</Td>
                <Td className="whitespace-nowrap text-right">{formatHours(r.avgProcessingHours)}</Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
    </Card>
  );
}
