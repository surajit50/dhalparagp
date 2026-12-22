"use client";

import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Printer } from "lucide-react";
import { blockname, gpaddress, gpcode, gpname } from "@/constants/gpinfor";
import { formatDate } from "@/utils/utils";
import type { CancelledWorkOrderItem } from "./client";

interface UnrefundedEmdPrintButtonProps {
  cancellations: CancelledWorkOrderItem[];
  fundFilter: string;
  nitFilter: string;
}

interface UnrefundedRow {
  sl: number;
  nitDetails: string;
  workOrderNo: string;
  workDescription: string;
  schemeName: string;
  agencyName: string;
  cancelDate: string;
  cancelReason: string;
  status: string;
  amount: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function extractRemarkField(
  remarks: string | null,
  fieldLabel: string
): string {
  if (!remarks) return "";
  const regex = new RegExp(`${fieldLabel}:\\s*([^|]+)`, "i");
  const match = remarks.match(regex);
  return match?.[1]?.trim() ?? "";
}

function formatInr(amount: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

export function UnrefundedEmdPrintButton({
  cancellations,
  fundFilter,
  nitFilter,
}: UnrefundedEmdPrintButtonProps) {
  const unrefundedRows = useMemo<UnrefundedRow[]>(() => {
    const rows: UnrefundedRow[] = [];

    for (const item of cancellations) {
      const nitYear = item.nitMemoDate
        ? new Date(item.nitMemoDate).getFullYear()
        : "";
      const nitDetails =
        item.nitMemoNumber != null
          ? `${item.nitMemoNumber}/${gpcode}${nitYear ? `/${nitYear}` : ""}${
              item.workslno != null ? ` (Sl. ${item.workslno})` : ""
            }`
          : "N/A";
      const workOrderNo = extractRemarkField(item.remarks, "Work Order No") || "—";
      const cancelDate = formatDate(new Date(item.cancelDate));

      if (item.emdRefund.hasRegisterEntries) {
        const dueEntries = item.emdRefund.entries.filter((e) => e.isRefundDue);
        for (const entry of dueEntries) {
          rows.push({
            sl: rows.length + 1,
            nitDetails,
            workOrderNo,
            workDescription: item.activityDescription || "—",
            schemeName: item.schemeName || "—",
            agencyName: entry.agencyName || "Unknown Agency",
            cancelDate,
            cancelReason: item.cancelReason,
            status: entry.status.replace(/_/g, " "),
            amount: entry.amount,
          });
        }
      } else if (item.emdRefund.workEmdFee > 0) {
        const fallbackAgency =
          extractRemarkField(item.remarks, "Agency") || "Not in EMD Register";
        rows.push({
          sl: rows.length + 1,
          nitDetails,
          workOrderNo,
          workDescription: item.activityDescription || "—",
          schemeName: item.schemeName || "—",
          agencyName: fallbackAgency,
          cancelDate,
          cancelReason: item.cancelReason,
          status: "No Register Entry",
          amount: item.emdRefund.workEmdFee,
        });
      }
    }

    return rows;
  }, [cancellations]);

  const totalPendingAmount = useMemo(
    () => unrefundedRows.reduce((sum, row) => sum + row.amount, 0),
    [unrefundedRows]
  );

  const uniqueAgencyCount = useMemo(
    () => new Set(unrefundedRows.map((r) => r.agencyName)).size,
    [unrefundedRows]
  );

  const handlePrint = () => {
    const win = window.open("", "_blank", "width=1100,height=750");
    if (!win) {
      alert("Please allow pop-ups to print the report.");
      return;
    }

    const generatedOn = new Date().toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    });

    const tableRowsHtml = unrefundedRows
      .map(
        (row) => `
          <tr>
            <td class="text-center">${row.sl}</td>
            <td>${escapeHtml(row.nitDetails)}</td>
            <td>${escapeHtml(row.workOrderNo)}</td>
            <td>
              <div class="work-desc">${escapeHtml(row.workDescription)}</div>
              <div class="sub-text">Fund: ${escapeHtml(row.schemeName)}</div>
            </td>
            <td class="font-semibold">${escapeHtml(row.agencyName)}</td>
            <td>
              <div>${escapeHtml(row.cancelDate)}</div>
              <div class="sub-text">${escapeHtml(row.cancelReason)}</div>
            </td>
            <td>
              <span class="status-badge">${escapeHtml(row.status)}</span>
            </td>
            <td class="text-right font-semibold">${escapeHtml(
              formatInr(row.amount)
            )}</td>
          </tr>
        `
      )
      .join("");

    win.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <meta charset="utf-8" />
          <title>Un-Refunded EMD Agency Report - ${escapeHtml(gpname)}</title>
          <style>
            @page {
              size: A4 landscape;
              margin: 12mm;
            }
            * {
              box-sizing: border-box;
            }
            body {
              font-family: Arial, Helvetica, sans-serif;
              font-size: 10pt;
              color: #111827;
              margin: 0;
              padding: 0;
            }
            .header {
              text-align: center;
              border-bottom: 2px solid #1e293b;
              padding-bottom: 10px;
              margin-bottom: 14px;
            }
            .gp-name {
              font-size: 16pt;
              font-weight: bold;
              letter-spacing: 0.5px;
              margin: 0;
            }
            .gp-sub {
              font-size: 9.5pt;
              color: #374151;
              margin: 3px 0;
            }
            .report-title {
              font-size: 12.5pt;
              font-weight: bold;
              margin-top: 8px;
              text-decoration: underline;
              color: #991b1b;
            }
            .meta-bar {
              display: flex;
              justify-content: space-between;
              flex-wrap: wrap;
              gap: 8px;
              font-size: 9pt;
              background: #f8fafc;
              border: 1px solid #cbd5e1;
              padding: 8px 12px;
              margin-bottom: 12px;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-top: 6px;
            }
            th, td {
              border: 1px solid #94a3b8;
              padding: 6px 8px;
              vertical-align: top;
              text-align: left;
              font-size: 9pt;
            }
            th {
              background-color: #f1f5f9;
              font-weight: bold;
              color: #0f172a;
            }
            .text-center { text-align: center; }
            .text-right { text-align: right; }
            .font-semibold { font-weight: 600; }
            .work-desc {
              max-width: 260px;
            }
            .sub-text {
              font-size: 8pt;
              color: #475569;
              margin-top: 2px;
            }
            .status-badge {
              display: inline-block;
              font-size: 7.5pt;
              font-weight: 600;
              padding: 2px 6px;
              border: 1px solid #93c5fd;
              background-color: #eff6ff;
              color: #1d4ed8;
              border-radius: 3px;
              white-space: nowrap;
            }
            .total-row td {
              background-color: #f8fafc;
              font-weight: bold;
              font-size: 9.5pt;
            }
            .summary-box {
              margin-top: 14px;
              display: inline-block;
              border: 1px solid #cbd5e1;
              background-color: #f8fafc;
              padding: 10px 16px;
              font-size: 9.5pt;
              min-width: 300px;
            }
            .summary-box div {
              margin: 3px 0;
            }
            .footer {
              margin-top: 56px;
              display: flex;
              justify-content: space-between;
              padding: 0 20px;
            }
            .sig-box {
              text-align: center;
              width: 210px;
              font-size: 9pt;
            }
            .sig-line {
              border-top: 1px solid #334155;
              margin-top: 40px;
              padding-top: 4px;
              font-weight: 600;
            }
          </style>
        </head>
        <body>
          <div class="header">
            <p class="gp-name">${escapeHtml(gpname)}</p>
            <p class="gp-sub">${escapeHtml(gpaddress)} • Block: ${escapeHtml(
      blockname
    )}</p>
            <p class="report-title">Report of Un-Refunded EMD Agencies (Cancelled Work Orders)</p>
          </div>

          <div class="meta-bar">
            <div><strong>Date:</strong> ${escapeHtml(generatedOn)}</div>
            <div><strong>Fund:</strong> ${escapeHtml(
              fundFilter === "all" ? "All Funds" : fundFilter
            )}</div>
            <div><strong>NIT:</strong> ${escapeHtml(
              nitFilter === "all" ? "All NITs" : nitFilter
            )}</div>
            <div><strong>Pending Entries:</strong> ${unrefundedRows.length}</div>
            <div><strong>Total Pending EMD:</strong> ${escapeHtml(
              formatInr(totalPendingAmount)
            )}</div>
          </div>

          <table>
            <thead>
              <tr>
                <th class="text-center" style="width: 36px;">Sl.</th>
                <th style="width: 115px;">NIT Details</th>
                <th style="width: 95px;">WO No</th>
                <th>Work Description &amp; Fund</th>
                <th style="width: 165px;">Agency Name</th>
                <th style="width: 145px;">Cancel Date &amp; Reason</th>
                <th style="width: 95px;">EMD Status</th>
                <th class="text-right" style="width: 105px;">EMD Amount</th>
              </tr>
            </thead>
            <tbody>
              ${tableRowsHtml}
              <tr class="total-row">
                <td colspan="7" class="text-right">Total Un-Refunded EMD Amount</td>
                <td class="text-right">${escapeHtml(
                  formatInr(totalPendingAmount)
                )}</td>
              </tr>
            </tbody>
          </table>

          <div class="summary-box">
            <div><strong>Total Un-Refunded Entries:</strong> ${unrefundedRows.length}</div>
            <div><strong>Unique Agencies:</strong> ${uniqueAgencyCount}</div>
            <div><strong>Total EMD Amount Pending Refund:</strong> ${escapeHtml(
              formatInr(totalPendingAmount)
            )}</div>
          </div>

          <div class="footer">
            <div class="sig-box">
              <div class="sig-line">Prepared By</div>
            </div>
            <div class="sig-box">
              <div class="sig-line">Executive Assistant / Secretary</div>
            </div>
            <div class="sig-box">
              <div class="sig-line">Prodhan<br/>${escapeHtml(gpname)}</div>
            </div>
          </div>

          <script>
            window.onload = function() {
              window.print();
              window.onafterprint = function() { window.close(); };
            };
          </script>
        </body>
      </html>
    `);
    win.document.close();
  };

  return (
    <Button
      type="button"
      variant="outline"
      size="sm"
      onClick={handlePrint}
      disabled={unrefundedRows.length === 0}
      title={
        unrefundedRows.length === 0
          ? "No un-refunded agencies to print"
          : `Print report of ${unrefundedRows.length} un-refunded EMD entries`
      }
      className="gap-1.5"
    >
      <Printer className="h-4 w-4" />
      Print Un-Refunded Report ({unrefundedRows.length})
    </Button>
  );
}
