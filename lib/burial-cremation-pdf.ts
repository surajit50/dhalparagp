"use client";

import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import QRCode from "qrcode";
import * as XLSX from "xlsx";
import { format } from "date-fns";

export interface CertificateRegistrationMeta {
  village?: string | null;
  postOffice?: string | null;
  policeStation?: string | null;
  district?: string | null;
  state?: string | null;
  timeOfDeath?: string | null;
  placeOfDeath?: string | null;
  relationWithParentOrSpouse?: string | null;
  permanentAddress?: string | null;
  relationshipWithDeceased?: string | null;
  medicalCertIssuedBy?: string | null;
  disposalOrderRef?: string | null;
  registerEntryNo?: string | null;
}

export interface CertificatePrintExtras {
  placeOfDeath?: string;
  medicalCertIssuedBy?: string;
  disposalOrderRef?: string;
  registerEntryNo?: string;
  relationLabel?: string;
  showQrCode?: boolean;
}

export interface CertificatePDFInput {
  id: string;
  certificateNo: string;
  verificationCode: string;
  certificateType: "CREMATION" | "BURIAL" | string;
  registrationNo: string;
  deceasedName: string;
  fatherOrHusbandName: string;
  ageDisplay: string;
  gender: string;
  dateOfDeath: Date | string;
  dateOfDisposal: Date | string;
  disposalPlaceName: string;
  villageOrAddress: string;
  informantName: string;
  gpName: string;
  gpAddress: string;
  blockName?: string | null;
  issueDate: Date | string;
  issuePlace: string;
  issuingAuthorityName: string;
  issuingAuthorityDesignation: string;
  status: string;
  cancellationReason?: string | null;
  registration?: CertificateRegistrationMeta | null;
}

export function extractGpHeaderParts(cert: CertificatePDFInput) {
  const rawGp = (cert.gpName || "").trim();
  const gpShort =
    rawGp.replace(/\s+gram\s+panchayat\s*$/i, "").trim() || rawGp;
  const gpFull = /gram\s+panchayat$/i.test(rawGp)
    ? rawGp
    : `${rawGp} GRAM PANCHAYAT`;

  const addr = `${cert.gpAddress || ""} ${cert.villageOrAddress || ""}`;
  const poMatch = addr.match(/P\.?\s*O\.?\s*[-:]?\s*([^,]+)/i);
  const psMatch = addr.match(/P\.?\s*S\.?\s*[-:]?\s*([^,]+)/i);
  const distMatch = addr.match(/Dist(?:rict)?\.?\s*[-:]?\s*([^,]+)/i);

  const gpPostOffice = poMatch?.[1]?.trim() || cert.registration?.postOffice || "";
  const gpPoliceStation =
    psMatch?.[1]?.trim() || cert.registration?.policeStation || "";
  const blockName = (cert.blockName || "")
    .replace(/\s*Dev\.?\s*$/i, "")
    .trim();
  const district =
    cert.registration?.district?.trim() ||
    distMatch?.[1]?.trim() ||
    "Dakshin Dinajpur";

  const village =
    cert.registration?.village?.trim() ||
    (cert.villageOrAddress || "").split(",")[0]?.trim() ||
    "";
  const resPostOffice =
    cert.registration?.postOffice?.trim() || gpPostOffice || "";

  const salutation =
    cert.gender === "MALE"
      ? "Shri"
      : cert.gender === "FEMALE"
      ? "Smt."
      : "Shri/Smt.";

  const defaultRelationLabel =
    cert.registration?.relationWithParentOrSpouse?.trim() ||
    (cert.gender === "MALE"
      ? "Son of"
      : cert.gender === "FEMALE"
      ? "Daughter/Wife of"
      : "Son/Daughter/Wife of");

  return {
    gpShort,
    gpFull,
    gpPostOffice,
    gpPoliceStation,
    blockName,
    district,
    village,
    resPostOffice,
    salutation,
    defaultRelationLabel,
  };
}

function fmtDate(val: Date | string | null | undefined): string {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "—";
  return format(d, "dd/MM/yyyy");
}

function fmtGender(g: string): string {
  if (g === "MALE") return "Male";
  if (g === "FEMALE") return "Female";
  if (g === "OTHER") return "Other";
  return g;
}

export async function generateBurialCremationCertificatePDF(
  cert: CertificatePDFInput,
  originUrl?: string,
  extras?: CertificatePrintExtras
) {
  const doc = new jsPDF({ orientation: "portrait", unit: "pt", format: "a4" });
  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const margin = 52;
  const contentWidth = pageWidth - margin * 2;
  const isCremation = cert.certificateType === "CREMATION";
  const parts = extractGpHeaderParts(cert);

  const placeOfDeath =
    extras?.placeOfDeath !== undefined
      ? extras.placeOfDeath.trim()
      : cert.registration?.placeOfDeath?.trim() || "";
  const medicalCertIssuedBy =
    extras?.medicalCertIssuedBy !== undefined
      ? extras.medicalCertIssuedBy.trim()
      : cert.registration?.medicalCertIssuedBy?.trim() || "";
  const disposalOrderRef =
    extras?.disposalOrderRef !== undefined
      ? extras.disposalOrderRef.trim()
      : cert.registration?.disposalOrderRef?.trim() || "";
  const registerEntryNo =
    extras?.registerEntryNo !== undefined
      ? extras.registerEntryNo.trim()
      : cert.registration?.registerEntryNo?.trim() || cert.registrationNo || "";
  const relationLabel =
    extras?.relationLabel?.trim() || parts.defaultRelationLabel;
  const showQrCode = extras?.showQrCode !== false;

  const drawInlineField = (
    text: string,
    x: number,
    yPos: number,
    width: number,
    fontSize = 10.5
  ) => {
    doc.setFont("times", "bold");
    doc.setFontSize(fontSize);
    if (text) {
      doc.text(text, x + width / 2, yPos - 2, {
        align: "center",
        maxWidth: width - 4,
      });
    }
    doc.setDrawColor("#0f172a");
    doc.setLineWidth(0.7);
    doc.line(x, yPos + 1, x + width, yPos + 1);
    doc.setFont("times", "normal");
  };

  let y = 62;

  // Cancelled Notice if applicable
  if (cert.status === "CANCELLED") {
    doc.setFont("times", "bold");
    doc.setFontSize(12);
    doc.setTextColor("#b91c1c");
    doc.text(
      `[ CANCELLED — ${cert.cancellationReason || "Cancelled by Authority"} ]`,
      pageWidth / 2,
      y - 18,
      { align: "center" }
    );
    doc.setTextColor("#0f172a");
  }

  // Header: OFFICE OF THE _____ GRAM PANCHAYAT
  doc.setFont("times", "bold");
  doc.setFontSize(14);
  doc.setTextColor("#0f172a");
  doc.text(
    `OFFICE OF THE ${parts.gpShort.toUpperCase()} GRAM PANCHAYAT`,
    pageWidth / 2,
    y,
    { align: "center" }
  );
  y += 18;

  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  doc.text(
    `P.O. ${parts.gpPostOffice || "____________"}, P.S. ${parts.gpPoliceStation || "____________"}`,
    pageWidth / 2,
    y,
    { align: "center" }
  );
  y += 15;

  doc.text(
    `Block: ${parts.blockName || "____________"}, District: ${parts.district || "____________"}, West Bengal`,
    pageWidth / 2,
    y,
    { align: "center" }
  );
  y += 28;

  // Title (underlined)
  const title = isCremation ? "CREMATION CERTIFICATE" : "BURIAL CERTIFICATE";
  doc.setFont("times", "bold");
  doc.setFontSize(14);
  doc.text(title, pageWidth / 2, y, { align: "center" });
  const titleWidth = doc.getTextWidth(title);
  doc.setDrawColor("#0f172a");
  doc.setLineWidth(1);
  doc.line(
    pageWidth / 2 - titleWidth / 2,
    y + 2.5,
    pageWidth / 2 + titleWidth / 2,
    y + 2.5
  );
  y += 28;

  // Certificate No. & Date of Issue
  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  doc.text("Certificate No.:", margin, y);
  drawInlineField(cert.certificateNo, margin + 78, y, 165, 10);

  doc.text("Date of Issue:", pageWidth - margin - 165, y);
  drawInlineField(fmtDate(cert.issueDate), pageWidth - margin - 95, y, 95, 10);
  y += 28;

  // Paragraph 1
  const ageText = /year|month|day/i.test(cert.ageDisplay)
    ? cert.ageDisplay
    : `${cert.ageDisplay} years`;
  const deathDateStr = fmtDate(cert.dateOfDeath);
  const disposalDateStr = fmtDate(cert.dateOfDisposal);
  const groundType = isCremation
    ? "Cremation Ground / Burning Ghat"
    : "Burial Ground / Kabarsthan";
  const verb = isCremation ? "cremated" : "buried";
  const placeDeathDisplay = placeOfDeath || "________________________";

  doc.setFont("times", "normal");
  doc.setFontSize(10.8);
  const para1 =
    `This is to certify that ${parts.salutation} ${cert.deceasedName}, aged about ${ageText}, ` +
    `${relationLabel} Late ${cert.fatherOrHusbandName}, residing at Village ${parts.village || "____________"}, ` +
    `P.O. ${parts.resPostOffice || "____________"}, Gram Panchayat ${parts.gpShort}, ` +
    `Block ${parts.blockName || "____________"}, District ${parts.district || "____________"}, ` +
    `passed away on ${deathDateStr} at ${placeDeathDisplay}.`;
  const para1Lines = doc.splitTextToSize(para1, contentWidth);
  doc.text(para1Lines, margin, y, { align: "justify", lineHeightFactor: 1.5 });
  y += para1Lines.length * 16.5 + 14;

  // Paragraph 2
  const para2 =
    `As per the information and documents furnished and verified, his/her dead body was ${verb} at ` +
    `${cert.disposalPlaceName} ${groundType}, situated within the jurisdiction of ` +
    `${parts.gpShort} Gram Panchayat, on ${disposalDateStr}.`;
  const para2Lines = doc.splitTextToSize(para2, contentWidth);
  doc.text(para2Lines, margin, y, { align: "justify", lineHeightFactor: 1.5 });
  y += para2Lines.length * 16.5 + 16;

  // DETAILS OF DEATH heading
  doc.setFont("times", "bold");
  doc.setFontSize(11);
  const detailsHeading = "DETAILS OF DEATH";
  doc.text(detailsHeading, margin, y);
  doc.line(margin, y + 2, margin + doc.getTextWidth(detailsHeading), y + 2);
  y += 10;

  // 9-row numbered table matching official sample
  const rows: Array<[string, string]> = [
    ["1. Name of the deceased", cert.deceasedName],
    ["2. Age", cert.ageDisplay],
    ["3. Sex", fmtGender(cert.gender)],
    ["4. Father's/Husband's name", cert.fatherOrHusbandName],
    ["5. Residential address", cert.villageOrAddress],
    ["6. Date of death", deathDateStr],
    ["7. Place of death", placeOfDeath],
    [isCremation ? "8. Date of cremation" : "8. Date of burial", disposalDateStr],
    [
      isCremation ? "9. Name of cremation ground" : "9. Name of burial ground",
      cert.disposalPlaceName,
    ],
  ];

  autoTable(doc, {
    startY: y,
    margin: { left: margin, right: margin },
    theme: "grid",
    styles: {
      font: "times",
      fontSize: 10,
      cellPadding: 5,
      textColor: "#0f172a",
      lineColor: "#0f172a",
      lineWidth: 0.65,
    },
    columnStyles: {
      0: { cellWidth: 185, fontStyle: "normal" },
      1: { cellWidth: contentWidth - 185, fontStyle: "bold" },
    },
    body: rows,
  });

  const finalY =
    (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable
      ?.finalY ?? y + 210;
  y = finalY + 26;

  // REFERENCE DOCUMENTS section
  doc.setFont("times", "bold");
  doc.setFontSize(11);
  const refHeading = "REFERENCE DOCUMENTS";
  doc.text(refHeading, margin, y);
  doc.line(margin, y + 2, margin + doc.getTextWidth(refHeading), y + 2);
  y += 20;

  doc.setFont("times", "normal");
  doc.setFontSize(10.5);

  const ref1Label = "1. Medical Death Certificate issued by:";
  doc.text(ref1Label, margin, y);
  const ref1X = margin + doc.getTextWidth(ref1Label) + 6;
  drawInlineField(medicalCertIssuedBy, ref1X, y, Math.max(120, contentWidth - (ref1X - margin) - 40), 10);
  y += 22;

  const ref2Label = "2. Disposal Order / Police Permission, if applicable:";
  doc.text(ref2Label, margin, y);
  const ref2X = margin + doc.getTextWidth(ref2Label) + 6;
  drawInlineField(disposalOrderRef, ref2X, y, Math.max(100, contentWidth - (ref2X - margin) - 40), 10);
  y += 22;

  const ref3Label = isCremation
    ? "3. Cremation Ground Register Entry No.:"
    : "3. Burial Ground Register Entry No.:";
  doc.text(ref3Label, margin, y);
  const ref3X = margin + doc.getTextWidth(ref3Label) + 6;
  drawInlineField(registerEntryNo, ref3X, y, Math.max(120, contentWidth - (ref3X - margin) - 40), 10);
  y += 24;

  // Closing official purpose statement
  doc.setFont("times", "normal");
  doc.setFontSize(10.5);
  const closingLines = doc.splitTextToSize(
    "This certificate is issued for official purposes, including submission before the competent authority, wherever required.",
    contentWidth
  );
  doc.text(closingLines, margin, y, { lineHeightFactor: 1.45 });

  // Bottom section: optional compact QR on left + Signature block on right
  const sigTopY = Math.min(Math.max(y + 68, pageHeight - 170), pageHeight - 150);

  if (showQrCode) {
    const baseOrigin =
      originUrl ||
      (typeof window !== "undefined"
        ? window.location.origin
        : "https://dhalparagp.in");
    const verifyUrl = `${baseOrigin}/verify-burial-cremation?code=${encodeURIComponent(
      cert.verificationCode
    )}`;
    try {
      const qrDataUrl = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 100 });
      doc.setDrawColor("#cbd5e1");
      doc.rect(margin, sigTopY, 68, 82);
      doc.addImage(qrDataUrl, "PNG", margin + 4, sigTopY + 3, 60, 60);
      doc.setFont("times", "bold");
      doc.setFontSize(6.5);
      doc.setTextColor("#334155");
      doc.text("SCAN TO VERIFY", margin + 34, sigTopY + 71, { align: "center" });
      doc.setFont("times", "normal");
      doc.setFontSize(6);
      doc.text(cert.verificationCode, margin + 34, sigTopY + 79, {
        align: "center",
      });
      doc.setTextColor("#0f172a");
    } catch (err) {
      console.error("QR generation error:", err);
    }
  }

  // Signature of Issuing Authority (right-aligned block matching sample)
  const sigBlockX = pageWidth - margin - 205;
  doc.setFont("times", "bold");
  doc.setFontSize(10.5);
  doc.text("Signature of Issuing Authority", pageWidth - margin, sigTopY + 8, {
    align: "right",
  });

  doc.setFont("times", "normal");
  doc.setFontSize(10);
  doc.text("Name:", sigBlockX, sigTopY + 32);
  drawInlineField(cert.issuingAuthorityName, sigBlockX + 34, sigTopY + 32, 171, 9.5);

  doc.text("Designation:", sigBlockX, sigTopY + 50);
  drawInlineField(
    cert.issuingAuthorityDesignation,
    sigBlockX + 58,
    sigTopY + 50,
    147,
    9.5
  );

  doc.text("Gram Panchayat:", sigBlockX, sigTopY + 68);
  drawInlineField(parts.gpShort, sigBlockX + 76, sigTopY + 68, 129, 9.5);

  doc.setFont("times", "normal");
  doc.setFontSize(10);
  doc.text("(Official Seal)", pageWidth - margin, sigTopY + 88, {
    align: "right",
  });

  doc.save(`${cert.certificateNo.replace(/\//g, "_")}.pdf`);
}

export function exportBurialCremationReportToExcel(
  rows: Array<Record<string, unknown>>,
  sheetName: string,
  fileName: string
) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${fileName}.xlsx`);
}

export function exportBurialCremationReportToPDF(params: {
  title: string;
  subtitle?: string;
  headers: string[];
  rows: Array<Array<string | number>>;
  fileName: string;
}) {
  const doc = new jsPDF({
    orientation: params.headers.length > 6 ? "landscape" : "portrait",
    unit: "pt",
    format: "a4",
  });

  const pageWidth = doc.internal.pageSize.getWidth();
  doc.setFont("times", "bold");
  doc.setFontSize(14);
  doc.text("NO. 3 DHALPARA GRAM PANCHAYAT", pageWidth / 2, 34, { align: "center" });
  doc.setFontSize(11);
  doc.text(params.title, pageWidth / 2, 52, { align: "center" });

  if (params.subtitle) {
    doc.setFont("times", "normal");
    doc.setFontSize(9.5);
    doc.setTextColor("#475569");
    doc.text(params.subtitle, pageWidth / 2, 67, { align: "center" });
  }

  autoTable(doc, {
    startY: params.subtitle ? 80 : 66,
    head: [params.headers],
    body: params.rows,
    styles: { fontSize: 8.5, cellPadding: 4 },
    headStyles: { fillColor: [30, 58, 95], textColor: 255 },
  });

  doc.save(`${params.fileName}.pdf`);
}
