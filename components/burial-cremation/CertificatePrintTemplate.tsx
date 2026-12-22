"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { format } from "date-fns";
import { QRCodeSVG } from "qrcode.react";
import {
  ArrowLeft,
  Download,
  Languages,
  Printer,
  ShieldCheck,
  AlertTriangle,
  SlidersHorizontal,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { toast } from "sonner";
import {
  extractGpHeaderParts,
  generateBurialCremationCertificatePDF,
  type CertificatePDFInput,
} from "@/lib/burial-cremation-pdf";
import { recordCertificateReprint } from "@/action/burial-cremation";

function escapeHtml(str: string) {
  return str
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function printCertificateNode(elementId: string, title: string) {
  if (typeof window === "undefined") return;
  const element = document.getElementById(elementId);
  if (!element) {
    window.print();
    return;
  }

  const existing = document.getElementById("bc-print-iframe");
  if (existing) existing.remove();

  const iframe = document.createElement("iframe");
  iframe.id = "bc-print-iframe";
  iframe.title = "Certificate Print Frame";
  iframe.setAttribute("aria-hidden", "true");
  iframe.style.position = "fixed";
  iframe.style.left = "-10000px";
  iframe.style.top = "0";
  iframe.style.width = "210mm";
  iframe.style.height = "297mm";
  iframe.style.border = "0";
  iframe.style.opacity = "0";
  iframe.style.pointerEvents = "none";
  document.body.appendChild(iframe);

  const iframeWin = iframe.contentWindow;
  const doc = iframeWin?.document;
  if (!iframeWin || !doc) {
    iframe.remove();
    window.print();
    return;
  }

  const headStyles = Array.from(
    document.querySelectorAll('link[rel="stylesheet"], style')
  )
    .map((node) => node.outerHTML)
    .join("\n");

  const cleanup = () => {
    if (document.body.contains(iframe)) {
      iframe.remove();
    }
  };

  doc.open();
  doc.write(`
    <!DOCTYPE html>
    <html lang="en" style="color-scheme: light;">
      <head>
        <meta charset="utf-8" />
        <title>${escapeHtml(title)}</title>
        ${headStyles}
        <style>
          @page {
            size: A4 portrait;
            margin: 10mm 12mm;
          }
          *, *::before, *::after {
            box-sizing: border-box !important;
          }
          html, body {
            background: #ffffff !important;
            color: #0f172a !important;
            margin: 0 !important;
            padding: 0 !important;
            width: 100% !important;
            height: auto !important;
            overflow: visible !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          #burial-cremation-certificate-sheet {
            width: 100% !important;
            max-width: 186mm !important;
            min-height: 272mm !important;
            margin: 0 auto !important;
            padding: 6mm 4mm !important;
            box-shadow: none !important;
            border: none !important;
            page-break-inside: avoid !important;
            break-inside: avoid !important;
          }
        </style>
      </head>
      <body>${element.outerHTML}</body>
    </html>
  `);
  doc.close();

  let printed = false;
  const triggerPrint = () => {
    if (printed) return;
    printed = true;
    iframeWin.addEventListener("afterprint", cleanup, { once: true });
    try {
      iframeWin.focus();
      iframeWin.print();
    } catch {
      cleanup();
      window.print();
      return;
    }
    setTimeout(cleanup, 60000);
  };

  const links = Array.from(doc.querySelectorAll('link[rel="stylesheet"]'));
  if (links.length === 0) {
    setTimeout(triggerPrint, 150);
    return;
  }

  let pending = links.length;
  const done = () => {
    pending -= 1;
    if (pending <= 0) {
      setTimeout(triggerPrint, 100);
    }
  };

  links.forEach((link) => {
    const htmlLink = link as HTMLLinkElement;
    if (htmlLink.sheet) {
      done();
    } else {
      htmlLink.addEventListener("load", done, { once: true });
      htmlLink.addEventListener("error", done, { once: true });
    }
  });

  setTimeout(triggerPrint, 1500);
}

interface CertificatePrintTemplateProps {
  certificate: CertificatePDFInput & {
    reprintCount?: number;
    isReissue?: boolean;
    previousCertificateNo?: string | null;
    reissueReason?: string | null;
    cancelledAt?: Date | string | null;
  };
  backHref: string;
}

function fmtDate(val: Date | string | null | undefined) {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "—";
  return format(d, "dd/MM/yyyy");
}

function fmtGender(g: string, lang: "en" | "bn") {
  if (lang === "bn") {
    if (g === "MALE") return "পুরুষ";
    if (g === "FEMALE") return "মহিলা";
    return "অন্যান্য";
  }
  if (g === "MALE") return "Male";
  if (g === "FEMALE") return "Female";
  return "Other";
}

function BlankLine({
  value,
  minWidth = "min-w-[90px]",
  bold = true,
}: {
  value?: string | null;
  minWidth?: string;
  bold?: boolean;
}) {
  const text = value?.trim();
  return (
    <span
      className={`inline-block border-b border-slate-900 px-1.5 text-center leading-tight ${minWidth} ${
        bold ? "font-bold" : "font-normal"
      }`}
    >
      {text || "\u00A0"}
    </span>
  );
}

export function CertificatePrintTemplate({
  certificate,
  backHref,
}: CertificatePrintTemplateProps) {
  const [lang, setLang] = useState<"en" | "bn">("en");
  const [downloading, setDownloading] = useState(false);
  const [showOptions, setShowOptions] = useState(false);
  const [reprintCount, setReprintCount] = useState(certificate.reprintCount || 0);

  const parts = useMemo(() => extractGpHeaderParts(certificate), [certificate]);
  const isCremation = certificate.certificateType === "CREMATION";

  const [relationLabel, setRelationLabel] = useState<string>(
    parts.defaultRelationLabel
  );
  const [placeOfDeath, setPlaceOfDeath] = useState<string>(
    certificate.registration?.placeOfDeath || ""
  );
  const [medicalCertIssuedBy, setMedicalCertIssuedBy] = useState<string>(
    certificate.registration?.medicalCertIssuedBy || ""
  );
  const [disposalOrderRef, setDisposalOrderRef] = useState<string>(
    certificate.registration?.disposalOrderRef || ""
  );
  const [registerEntryNo, setRegisterEntryNo] = useState<string>(
    certificate.registration?.registerEntryNo || certificate.registrationNo || ""
  );
  const [showQrCode, setShowQrCode] = useState<boolean>(true);

  const origin =
    typeof window !== "undefined" ? window.location.origin : "https://dhalparagp.in";
  const verifyUrl = `${origin}/verify-burial-cremation?code=${encodeURIComponent(
    certificate.verificationCode
  )}`;

  const handlePrint = async () => {
    printCertificateNode(
      "burial-cremation-certificate-sheet",
      `${isCremation ? "Cremation" : "Burial"}_Certificate_${certificate.certificateNo}`
    );
    try {
      const res = await recordCertificateReprint(certificate.id);
      if (res.success && res.data) {
        setReprintCount((res.data as { reprintCount: number }).reprintCount);
      }
    } catch (err) {
      console.error("Failed to log certificate print:", err);
    }
  };

  const handleDownloadPdf = async () => {
    setDownloading(true);
    try {
      await generateBurialCremationCertificatePDF(certificate, origin, {
        placeOfDeath,
        medicalCertIssuedBy,
        disposalOrderRef,
        registerEntryNo,
        relationLabel,
        showQrCode,
      });
      try {
        const res = await recordCertificateReprint(certificate.id);
        if (res.success && res.data) {
          setReprintCount((res.data as { reprintCount: number }).reprintCount);
        }
      } catch (err) {
        console.error("Failed to log certificate download:", err);
      }
      toast.success("A4 Certificate PDF downloaded");
    } catch (err) {
      console.error(err);
      toast.error("Failed to generate PDF");
    } finally {
      setDownloading(false);
    }
  };

  const ageNumber = certificate.ageDisplay.replace(/\s*(years?|months?|days?)$/i, "").trim();
  const hasNonYearUnit = /month|day/i.test(certificate.ageDisplay);
  const ageDisplayForPara = hasNonYearUnit ? certificate.ageDisplay : ageNumber;

  const bnRelation =
    relationLabel === "Son of"
      ? "পুত্র"
      : relationLabel === "Daughter of"
      ? "কন্যা"
      : relationLabel === "Wife of"
      ? "স্ত্রী"
      : "পুত্র/কন্যা/স্ত্রী";

  const detailRows: Array<{ label: string; value: string }> =
    lang === "en"
      ? [
          { label: "1. Name of the deceased", value: certificate.deceasedName },
          { label: "2. Age", value: certificate.ageDisplay },
          { label: "3. Sex", value: fmtGender(certificate.gender, lang) },
          {
            label: "4. Father's/Husband's name",
            value: certificate.fatherOrHusbandName,
          },
          {
            label: "5. Residential address",
            value: certificate.villageOrAddress,
          },
          { label: "6. Date of death", value: fmtDate(certificate.dateOfDeath) },
          { label: "7. Place of death", value: placeOfDeath.trim() },
          {
            label: isCremation ? "8. Date of cremation" : "8. Date of burial",
            value: fmtDate(certificate.dateOfDisposal),
          },
          {
            label: isCremation
              ? "9. Name of cremation ground"
              : "9. Name of burial ground",
            value: certificate.disposalPlaceName,
          },
        ]
      : [
          { label: "১. মৃত ব্যক্তির নাম", value: certificate.deceasedName },
          { label: "২. বয়স", value: certificate.ageDisplay },
          { label: "৩. লিঙ্গ", value: fmtGender(certificate.gender, lang) },
          {
            label: "৪. পিতা/স্বামীর নাম",
            value: certificate.fatherOrHusbandName,
          },
          { label: "৫. বসবাসের ঠিকানা", value: certificate.villageOrAddress },
          { label: "৬. মৃত্যুর তারিখ", value: fmtDate(certificate.dateOfDeath) },
          { label: "৭. মৃত্যুর স্থান", value: placeOfDeath.trim() },
          {
            label: isCremation
              ? "৮. দাহকার্যের তারিখ"
              : "৮. সমাধিস্থ করার তারিখ",
            value: fmtDate(certificate.dateOfDisposal),
          },
          {
            label: isCremation
              ? "৯. শ্মশানের নাম"
              : "৯. কবরস্থানের নাম",
            value: certificate.disposalPlaceName,
          },
        ];

  return (
    <div className="space-y-4">
      {/* Toolbar (hidden in print) */}
      <div className="max-w-[210mm] mx-auto bg-card border rounded-xl p-4 shadow-sm space-y-3 print:hidden">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 flex-wrap">
            <Button variant="outline" size="sm" asChild>
              <Link href={backHref}>
                <ArrowLeft className="w-4 h-4 mr-1.5" /> Back
              </Link>
            </Button>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-mono font-bold text-sm">
                  {certificate.certificateNo}
                </span>
                <Badge
                  variant={
                    certificate.status === "CANCELLED" ? "destructive" : "default"
                  }
                >
                  {certificate.status}
                </Badge>
                {certificate.isReissue && (
                  <Badge variant="secondary">Reissued</Badge>
                )}
              </div>
              <p className="text-xs text-muted-foreground">
                Prints/Downloads logged: {reprintCount}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="flex items-center rounded-lg border bg-muted/40 p-0.5">
              <Button
                type="button"
                size="sm"
                variant={lang === "en" ? "default" : "ghost"}
                className="h-7 px-2.5 text-xs"
                onClick={() => setLang("en")}
              >
                <Languages className="w-3.5 h-3.5 mr-1" /> English
              </Button>
              <Button
                type="button"
                size="sm"
                variant={lang === "bn" ? "default" : "ghost"}
                className="h-7 px-2.5 text-xs"
                onClick={() => setLang("bn")}
              >
                বাংলা
              </Button>
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setShowOptions((v) => !v)}
              className="gap-1.5"
            >
              <SlidersHorizontal className="w-4 h-4" />
              Fill Details
            </Button>

            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadPdf}
              disabled={downloading}
              className="gap-1.5"
            >
              <Download className="w-4 h-4" />
              {downloading ? "Generating..." : "Download A4 PDF"}
            </Button>

            <Button
              type="button"
              size="sm"
              onClick={handlePrint}
              className="gap-1.5 bg-slate-900 hover:bg-slate-800 text-white"
            >
              <Printer className="w-4 h-4" />
              Print Certificate ({lang === "en" ? "EN" : "BN"})
            </Button>
          </div>
        </div>

        {/* Optional fields for the official sample format (blank underlines when left empty) */}
        {showOptions && (
          <div className="border-t pt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 text-sm">
            <div className="space-y-1">
              <Label className="text-xs">Relation Wording</Label>
              <Select value={relationLabel} onValueChange={setRelationLabel}>
                <SelectTrigger className="h-8 text-xs">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Son of">Son of</SelectItem>
                  <SelectItem value="Daughter of">Daughter of</SelectItem>
                  <SelectItem value="Wife of">Wife of</SelectItem>
                  <SelectItem value="Daughter/Wife of">
                    Daughter/Wife of
                  </SelectItem>
                  <SelectItem value="Son/Daughter/Wife of">
                    Son/Daughter/Wife of
                  </SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1">
              <Label className="text-xs">Place of Death (optional)</Label>
              <Input
                className="h-8 text-xs"
                placeholder="Leave blank for handwritten line"
                value={placeOfDeath}
                onChange={(e) => setPlaceOfDeath(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">
                {isCremation
                  ? "Cremation Ground Register Entry No."
                  : "Burial Ground Register Entry No."}
              </Label>
              <Input
                className="h-8 text-xs"
                placeholder="Register Entry No."
                value={registerEntryNo}
                onChange={(e) => setRegisterEntryNo(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">
                Medical Death Certificate Issued By
              </Label>
              <Input
                className="h-8 text-xs"
                placeholder="Leave blank for handwritten line"
                value={medicalCertIssuedBy}
                onChange={(e) => setMedicalCertIssuedBy(e.target.value)}
              />
            </div>

            <div className="space-y-1">
              <Label className="text-xs">
                Disposal Order / Police Permission
              </Label>
              <Input
                className="h-8 text-xs"
                placeholder="If applicable"
                value={disposalOrderRef}
                onChange={(e) => setDisposalOrderRef(e.target.value)}
              />
            </div>

            <div className="flex items-end pb-1">
              <label className="flex items-center gap-2 text-xs cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={showQrCode}
                  onChange={(e) => setShowQrCode(e.target.checked)}
                  className="rounded border-slate-300"
                />
                Include verification QR code on certificate
              </label>
            </div>
          </div>
        )}
      </div>

      {/* A4 Official Certificate Sheet (matches Higher Authority sample PDF) */}
      <div
        id="burial-cremation-certificate-sheet"
        className="w-full max-w-[210mm] min-h-[290mm] mx-auto bg-white text-slate-950 px-10 py-12 sm:px-14 sm:py-14 shadow-lg border border-slate-200 flex flex-col justify-between relative print:shadow-none print:border-none print:m-0 print:mx-auto print:max-w-[186mm] print:min-h-[272mm] print:px-4 print:py-6"
        style={{ fontFamily: "'Times New Roman', 'Noto Sans Bengali', serif" }}
      >
        <div>
          {/* Cancelled Banner */}
          {certificate.status === "CANCELLED" && (
            <div className="mb-5 bg-red-50 border-2 border-red-600 rounded px-3 py-2 text-center">
              <div className="flex items-center justify-center gap-2 text-red-700 font-bold text-sm uppercase">
                <AlertTriangle className="w-4 h-4" />
                Certificate Cancelled
              </div>
              <p className="text-xs text-red-700 mt-0.5">
                Reason:{" "}
                {certificate.cancellationReason || "Cancelled by issuing authority"}
              </p>
            </div>
          )}

          {/* Header matching official sample */}
          <div className="text-center mb-7">
            <h1 className="text-lg sm:text-[19px] font-bold uppercase tracking-wide text-slate-950">
              {lang === "en" ? (
                <>
                  OFFICE OF THE{" "}
                  <BlankLine
                    value={parts.gpShort.toUpperCase()}
                    minWidth="min-w-[160px]"
                  />{" "}
                  GRAM PANCHAYAT
                </>
              ) : (
                <>
                  <BlankLine value={parts.gpShort} minWidth="min-w-[140px]" />{" "}
                  গ্রাম পঞ্চায়েত কার্যালয়
                </>
              )}
            </h1>
            <p className="text-[13px] font-bold text-slate-900 mt-2">
              {lang === "en" ? (
                <>
                  P.O.{" "}
                  <BlankLine
                    value={parts.gpPostOffice}
                    minWidth="min-w-[110px]"
                  />
                  , P.S.{" "}
                  <BlankLine
                    value={parts.gpPoliceStation}
                    minWidth="min-w-[110px]"
                  />
                </>
              ) : (
                <>
                  ডাকঘর:{" "}
                  <BlankLine
                    value={parts.gpPostOffice}
                    minWidth="min-w-[110px]"
                  />
                  , থানা:{" "}
                  <BlankLine
                    value={parts.gpPoliceStation}
                    minWidth="min-w-[110px]"
                  />
                </>
              )}
            </p>
            <p className="text-[13px] font-bold text-slate-900 mt-1">
              {lang === "en" ? (
                <>
                  Block:{" "}
                  <BlankLine
                    value={parts.blockName}
                    minWidth="min-w-[100px]"
                  />
                  , District:{" "}
                  <BlankLine value={parts.district} minWidth="min-w-[120px]" />
                  , West Bengal
                </>
              ) : (
                <>
                  ব্লক:{" "}
                  <BlankLine
                    value={parts.blockName}
                    minWidth="min-w-[100px]"
                  />
                  , জেলা:{" "}
                  <BlankLine value={parts.district} minWidth="min-w-[120px]" />
                  , পশ্চিমবঙ্গ
                </>
              )}
            </p>
          </div>

          {/* Title (bold underlined) */}
          <div className="text-center mb-6">
            <h2 className="text-lg sm:text-[19px] font-bold uppercase tracking-wide underline underline-offset-4">
              {lang === "en"
                ? isCremation
                  ? "CREMATION CERTIFICATE"
                  : "BURIAL CERTIFICATE"
                : isCremation
                ? "দাহকার্য শংসাপত্র"
                : "সমাধি শংসাপত্র"}
            </h2>
          </div>

          {/* Certificate No. & Date of Issue */}
          <div className="flex flex-wrap items-baseline justify-between gap-4 text-[13.5px] font-bold mb-6">
            <div>
              {lang === "en" ? "Certificate No.:" : "শংসাপত্র নং:"}{" "}
              <BlankLine
                value={certificate.certificateNo}
                minWidth="min-w-[175px]"
              />
            </div>
            <div>
              {lang === "en" ? "Date of Issue:" : "প্রদানের তারিখ:"}{" "}
              <BlankLine
                value={fmtDate(certificate.issueDate)}
                minWidth="min-w-[110px]"
              />
            </div>
          </div>

          {certificate.isReissue && certificate.previousCertificateNo && (
            <p className="text-xs italic text-slate-700 mb-3">
              Reissued in supersession of Certificate No.{" "}
              <span className="font-mono font-semibold">
                {certificate.previousCertificateNo}
              </span>
              .
            </p>
          )}

          {/* Paragraph 1 */}
          {lang === "en" ? (
            <p className="text-[14px] leading-[1.95] text-justify mb-4">
              This is to certify that{" "}
              <span className="font-bold">{parts.salutation}</span>{" "}
              <BlankLine
                value={certificate.deceasedName}
                minWidth="min-w-[210px]"
              />
              , aged about{" "}
              <BlankLine value={ageDisplayForPara} minWidth="min-w-[55px]" />
              {hasNonYearUnit ? "" : " years"}, {relationLabel}{" "}
              <span className="font-bold">Late</span>{" "}
              <BlankLine
                value={certificate.fatherOrHusbandName}
                minWidth="min-w-[205px]"
              />
              , residing at Village{" "}
              <BlankLine value={parts.village} minWidth="min-w-[130px]" />, P.O.{" "}
              <BlankLine value={parts.resPostOffice} minWidth="min-w-[120px]" />
              , Gram Panchayat{" "}
              <BlankLine value={parts.gpShort} minWidth="min-w-[145px]" />,
              Block{" "}
              <BlankLine value={parts.blockName} minWidth="min-w-[100px]" />,
              District{" "}
              <BlankLine value={parts.district} minWidth="min-w-[135px]" />,
              passed away on{" "}
              <BlankLine
                value={fmtDate(certificate.dateOfDeath)}
                minWidth="min-w-[105px]"
              />{" "}
              at <BlankLine value={placeOfDeath} minWidth="min-w-[140px]" />.
            </p>
          ) : (
            <p className="text-[14px] leading-[1.95] text-justify mb-4">
              এই মর্মে প্রত্যয়ন করা যাইতেছে যে,{" "}
              <BlankLine
                value={certificate.deceasedName}
                minWidth="min-w-[180px]"
              />
              , বয়স আনুমানিক{" "}
              <BlankLine
                value={certificate.ageDisplay}
                minWidth="min-w-[65px]"
              />
              , স্বর্গীয়{" "}
              <BlankLine
                value={certificate.fatherOrHusbandName}
                minWidth="min-w-[175px]"
              />
              -এর {bnRelation}, নিবাস গ্রাম{" "}
              <BlankLine value={parts.village} minWidth="min-w-[120px]" />,
              ডাকঘর{" "}
              <BlankLine value={parts.resPostOffice} minWidth="min-w-[110px]" />
              , গ্রাম পঞ্চায়েত{" "}
              <BlankLine value={parts.gpShort} minWidth="min-w-[130px]" />, ব্লক{" "}
              <BlankLine value={parts.blockName} minWidth="min-w-[95px]" />,
              জেলা{" "}
              <BlankLine value={parts.district} minWidth="min-w-[120px]" />, গত{" "}
              <BlankLine
                value={fmtDate(certificate.dateOfDeath)}
                minWidth="min-w-[100px]"
              />{" "}
              তারিখে <BlankLine value={placeOfDeath} minWidth="min-w-[120px]" />{" "}
              স্থানে পরলোকগমন করিয়াছেন।
            </p>
          )}

          {/* Paragraph 2 */}
          {lang === "en" ? (
            <p className="text-[14px] leading-[1.95] text-justify mb-5">
              As per the information and documents furnished and verified,
              his/her dead body was {isCremation ? "cremated" : "buried"} at{" "}
              <BlankLine
                value={certificate.disposalPlaceName}
                minWidth="min-w-[205px]"
              />{" "}
              {isCremation
                ? "Cremation Ground / Burning Ghat"
                : "Burial Ground / Kabarsthan"}
              , situated within the jurisdiction of{" "}
              <BlankLine value={parts.gpShort} minWidth="min-w-[165px]" /> Gram
              Panchayat, on{" "}
              <BlankLine
                value={fmtDate(certificate.dateOfDisposal)}
                minWidth="min-w-[110px]"
              />
              .
            </p>
          ) : (
            <p className="text-[14px] leading-[1.95] text-justify mb-5">
              দাখিলকৃত ও যাচাইকৃত তথ্য ও নথিপত্র অনুযায়ী, তাঁহার মৃতদেহ{" "}
              <BlankLine value={parts.gpShort} minWidth="min-w-[140px]" /> গ্রাম
              পঞ্চায়েত এলাকার অন্তর্গত{" "}
              <BlankLine
                value={certificate.disposalPlaceName}
                minWidth="min-w-[180px]"
              />{" "}
              {isCremation ? "শ্মশানে" : "কবরস্থানে"} গত{" "}
              <BlankLine
                value={fmtDate(certificate.dateOfDisposal)}
                minWidth="min-w-[105px]"
              />{" "}
              তারিখে যথাযথভাবে{" "}
              {isCremation ? "দাহ করা হইয়াছে" : "সমাধিস্থ করা হইয়াছে"}।
            </p>
          )}

          {/* DETAILS OF DEATH Table (exact 9 numbered rows) */}
          <div className="mb-6">
            <h3 className="text-[14px] font-bold uppercase underline underline-offset-4 mb-2">
              {lang === "en" ? "DETAILS OF DEATH" : "মৃত্যু সংক্রান্ত বিবরণ"}
            </h3>
            <table className="w-full border-collapse border border-slate-900 text-[13.5px]">
              <tbody>
                {detailRows.map((row) => (
                  <tr key={row.label}>
                    <td className="border border-slate-900 px-2.5 py-1.5 w-[38%] text-slate-950 align-top">
                      {row.label}
                    </td>
                    <td className="border border-slate-900 px-2.5 py-1.5 font-semibold text-slate-950 align-top">
                      {row.value || "\u00A0"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {/* REFERENCE DOCUMENTS */}
          <div className="mb-5">
            <h3 className="text-[14px] font-bold uppercase underline underline-offset-4 mb-3">
              {lang === "en" ? "REFERENCE DOCUMENTS" : "উল্লেখিত নথিপত্র"}
            </h3>
            <div className="space-y-3 text-[13.5px] leading-relaxed">
              <div className="flex flex-wrap items-baseline gap-1.5">
                <span>
                  {lang === "en"
                    ? "1. Medical Death Certificate issued by:"
                    : "১. চিকিৎসা মৃত্যু শংসাপত্র প্রদানকারী:"}
                </span>
                <BlankLine
                  value={medicalCertIssuedBy}
                  minWidth="flex-1 min-w-[200px]"
                />
              </div>
              <div className="flex flex-wrap items-baseline gap-1.5">
                <span>
                  {lang === "en"
                    ? "2. Disposal Order / Police Permission, if applicable:"
                    : "২. সৎকারের আদেশ / পুলিশের অনুমতি (প্রযোজ্য ক্ষেত্রে):"}
                </span>
                <BlankLine
                  value={disposalOrderRef}
                  minWidth="flex-1 min-w-[170px]"
                />
              </div>
              <div className="flex flex-wrap items-baseline gap-1.5">
                <span>
                  {lang === "en"
                    ? isCremation
                      ? "3. Cremation Ground Register Entry No.:"
                      : "3. Burial Ground Register Entry No.:"
                    : isCremation
                    ? "৩. শ্মশান রেজিস্টার নথিভুক্তিকরণ নং:"
                    : "৩. কবরস্থান রেজিস্টার নথিভুক্তিকরণ নং:"}
                </span>
                <BlankLine
                  value={registerEntryNo}
                  minWidth="flex-1 min-w-[200px]"
                />
              </div>
            </div>
          </div>

          {/* Official Purpose Closing Statement */}
          <p className="text-[13.5px] leading-relaxed mt-5">
            {lang === "en"
              ? "This certificate is issued for official purposes, including submission before the competent authority, wherever required."
              : "এই শংসাপত্রটি প্রয়োজনে উপযুক্ত কর্তৃপক্ষের নিকট দাখিলসহ সরকারি কাজের জন্য প্রদান করা হইল।"}
          </p>
        </div>

        {/* Footer: compact optional QR (left) + Signature of Issuing Authority (right) */}
        <div className="mt-12 flex items-end justify-between gap-6">
          <div>
            {showQrCode && (
              <div className="border border-slate-300 p-1.5 inline-flex flex-col items-center bg-white">
                <QRCodeSVG value={verifyUrl} size={64} level="M" />
                <span className="text-[8px] font-bold tracking-wider uppercase mt-1 text-slate-700 flex items-center gap-0.5">
                  <ShieldCheck className="w-2.5 h-2.5" />{" "}
                  {lang === "en" ? "SCAN TO VERIFY" : "যাচাই করুন"}
                </span>
                <span className="text-[7.5px] font-mono text-slate-600">
                  {certificate.verificationCode}
                </span>
              </div>
            )}
          </div>

          <div className="text-[13.5px] w-[265px] shrink-0">
            <p className="font-bold text-right mb-6">
              {lang === "en"
                ? "Signature of Issuing Authority"
                : "প্রদানকারী কর্তৃপক্ষের স্বাক্ষর"}
            </p>
            <div className="space-y-2">
              <div className="flex items-baseline gap-1.5">
                <span className="shrink-0">
                  {lang === "en" ? "Name:" : "নাম:"}
                </span>
                <BlankLine
                  value={certificate.issuingAuthorityName}
                  minWidth="flex-1"
                />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="shrink-0">
                  {lang === "en" ? "Designation:" : "পদবী:"}
                </span>
                <BlankLine
                  value={certificate.issuingAuthorityDesignation}
                  minWidth="flex-1"
                />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="shrink-0">
                  {lang === "en" ? "Gram Panchayat:" : "গ্রাম পঞ্চায়েত:"}
                </span>
                <BlankLine value={parts.gpShort} minWidth="flex-1" />
              </div>
            </div>
            <p className="text-right mt-2 text-[13px]">
              {lang === "en" ? "(Official Seal)" : "(দাপ্তরিক সীলমোহর)"}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
