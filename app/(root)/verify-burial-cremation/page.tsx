import React from "react";
import { format } from "date-fns";
import {
  AlertTriangle,
  Building2,
  Calendar,
  CheckCircle2,
  FileText,
  Flame,
  Landmark,
  MapPin,
  Search,
  ShieldCheck,
  User,
  XCircle,
} from "lucide-react";
import { verifyBurialCremationCertificate } from "@/action/burial-cremation";

export const metadata = {
  title: "Verify Burial / Cremation Certificate | No. 3 Dhalpara Gram Panchayat",
  description:
    "Public online verification portal for Burial and Cremation Certificates issued by the Gram Panchayat.",
};

function fmt(d: Date | string | null | undefined) {
  if (!d) return "—";
  const date = new Date(d);
  if (Number.isNaN(date.getTime())) return "—";
  return format(date, "dd MMMM yyyy");
}

interface PageProps {
  searchParams: Promise<{ code?: string; cert?: string }>;
}

export default async function VerifyBurialCremationPage({
  searchParams,
}: PageProps) {
  const { code, cert } = await searchParams;
  const query = (code || cert || "").trim();

  const res = query ? await verifyBurialCremationCertificate(query) : null;
  const record = res?.success && res.data ? res.data : null;
  const isCancelled = record?.status === "CANCELLED";
  const isCremation = record?.certificateType === "CREMATION";

  return (
    <div className="min-h-[75vh] flex flex-col items-center py-10 px-4">
      {/* Header */}
      <div className="w-full max-w-2xl text-center mb-8">
        <div className="inline-flex items-center gap-2 bg-orange-50 border border-orange-200 text-orange-800 text-xs font-bold px-4 py-1.5 rounded-full mb-4 tracking-wider uppercase">
          <ShieldCheck className="h-4 w-4 text-orange-600" />
          Official Certificate Verification Portal
        </div>
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900">
          No. 3 Dhalpara Gram Panchayat
        </h1>
        <p className="text-sm sm:text-base text-slate-600 mt-1">
          Verify Authenticity of Burial &amp; Cremation Certificates
        </p>
      </div>

      {/* Search Form */}
      <form
        method="GET"
        action="/verify-burial-cremation"
        className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl shadow-sm p-4 sm:p-5 mb-6 flex flex-col sm:flex-row gap-3"
      >
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5" />
          <input
            type="text"
            name="code"
            defaultValue={query}
            placeholder="Enter Certificate No. (e.g. DGP/CRM/2026/0001) or Verification Code"
            className="w-full pl-10 pr-4 py-2.5 text-sm border border-slate-300 rounded-xl focus:outline-none focus:ring-2 focus:ring-orange-500"
          />
        </div>
        <button
          type="submit"
          className="px-6 py-2.5 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl transition-colors"
        >
          Verify Certificate
        </button>
      </form>

      {/* Empty prompt */}
      {!query && (
        <div className="w-full max-w-2xl bg-white border border-slate-200 rounded-2xl p-10 text-center shadow-sm">
          <FileText className="w-12 h-12 text-slate-300 mx-auto mb-3" />
          <h2 className="text-lg font-bold text-slate-800">
            Scan QR Code or Enter Certificate Number
          </h2>
          <p className="text-sm text-slate-500 mt-1 max-w-md mx-auto">
            Use the QR code printed on the official certificate or enter the
            Certificate Number / Verification ID above to check its status.
          </p>
        </div>
      )}

      {/* Not Found */}
      {query && !record && (
        <div className="w-full max-w-2xl bg-red-50 border border-red-200 rounded-2xl p-8 text-center shadow-sm">
          <div className="w-14 h-14 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
            <XCircle className="w-8 h-8 text-red-600" />
          </div>
          <h2 className="text-xl font-bold text-red-900">
            Certificate Not Found
          </h2>
          <p className="text-sm text-red-700 mt-2 max-w-md mx-auto">
            No Burial or Cremation Certificate matches{" "}
            <span className="font-mono font-bold bg-red-100 px-2 py-0.5 rounded">
              {query}
            </span>
            . Please verify the number or contact the Gram Panchayat office.
          </p>
        </div>
      )}

      {/* Found */}
      {record && (
        <div className="w-full max-w-2xl space-y-5">
          {/* Status Banner */}
          <div
            className={`rounded-2xl border p-6 shadow-sm flex flex-col sm:flex-row items-center gap-4 ${
              isCancelled
                ? "bg-red-50 border-red-200"
                : "bg-emerald-50 border-emerald-200"
            }`}
          >
            <div
              className={`w-16 h-16 rounded-full flex items-center justify-center shrink-0 ${
                isCancelled ? "bg-red-100" : "bg-emerald-100"
              }`}
            >
              {isCancelled ? (
                <AlertTriangle className="w-8 h-8 text-red-600" />
              ) : (
                <CheckCircle2 className="w-8 h-8 text-emerald-600" />
              )}
            </div>
            <div className="text-center sm:text-left">
              <span
                className={`inline-block text-xs font-bold uppercase tracking-wider px-2.5 py-0.5 rounded-full mb-1.5 ${
                  isCancelled
                    ? "bg-red-100 text-red-700"
                    : "bg-emerald-100 text-emerald-700"
                }`}
              >
                {isCancelled ? "Cancelled Certificate" : "Verified & Authentic"}
              </span>
              <h2
                className={`text-xl sm:text-2xl font-extrabold font-mono ${
                  isCancelled ? "text-red-900" : "text-emerald-950"
                }`}
              >
                {record.certificateNo}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Verification ID: {record.verificationCode} &bull; Issued by{" "}
                {record.gpName}
              </p>
              {isCancelled && record.cancellationReason && (
                <p className="text-xs font-semibold text-red-700 mt-1.5">
                  Cancellation Reason: {record.cancellationReason}
                </p>
              )}
            </div>
          </div>

          {/* Public Details Card (No Aadhaar or Mobile exposed) */}
          <div className="bg-white border border-slate-200 rounded-2xl shadow-sm overflow-hidden">
            <div className="bg-slate-50 border-b border-slate-200 px-6 py-3 flex items-center justify-between">
              <span className="text-sm font-bold text-slate-800 flex items-center gap-2">
                {isCremation ? (
                  <Flame className="w-4 h-4 text-amber-600" />
                ) : (
                  <Landmark className="w-4 h-4 text-emerald-600" />
                )}
                {isCremation ? "Certificate of Cremation" : "Certificate of Burial"}
              </span>
              <span className="text-xs font-medium text-slate-500">
                Issued: {fmt(record.issueDate)}
              </span>
            </div>

            <div className="p-6 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div className="flex items-start gap-2.5">
                <User className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Deceased Person</p>
                  <p className="font-bold text-slate-900">{record.deceasedName}</p>
                  <p className="text-xs text-slate-600">
                    C/o: {record.fatherOrHusbandName}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <FileText className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Age &amp; Gender</p>
                  <p className="font-semibold text-slate-900">
                    {record.ageDisplay} &bull; {record.gender}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <Calendar className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Date of Death</p>
                  <p className="font-semibold text-slate-900">
                    {fmt(record.dateOfDeath)}
                  </p>
                  <p className="text-xs text-slate-500 mt-0.5">
                    {isCremation ? "Cremation" : "Burial"} Date:{" "}
                    {fmt(record.dateOfDisposal)}
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">
                    {isCremation ? "Samsan Name" : "Kabarsthan Name"}
                  </p>
                  <p className="font-semibold text-slate-900">
                    {record.disposalPlaceName}
                  </p>
                  <p className="text-xs text-slate-500">Village: {record.village}</p>
                </div>
              </div>

              <div className="sm:col-span-2 flex items-start gap-2.5 pt-2 border-t border-slate-100">
                <Building2 className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
                <div>
                  <p className="text-xs text-slate-500">Issuing Authority</p>
                  <p className="font-semibold text-slate-900">{record.gpName}</p>
                  <p className="text-xs text-slate-500">
                    {record.gpAddress} (Place of Issue: {record.issuePlace})
                  </p>
                </div>
              </div>
            </div>

            <div className="bg-slate-50 border-t border-slate-200 px-6 py-3 text-[11px] text-slate-500 text-center">
              Privacy Notice: Personal identifiers such as Aadhaar number and
              informant contact details are masked for citizen privacy. This
              certificate confirms Samsan/Kabarsthan disposal only and is not a
              statutory Death Registration Certificate.
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
