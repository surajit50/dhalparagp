"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "sonner";
import { gpcode } from "@/constants/gpinfor";
import { formatDate } from "@/utils/utils";
import { UnrefundedEmdPrintButton } from "./unrefunded-emd-print";
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ExternalLink,
  FileText,
  FileX,
  IndianRupee,
  Loader2,
  Search,
  ShieldAlert,
  X,
} from "lucide-react";

export interface EmdRefundEntry {
  id: string;
  agencyName: string;
  amount: number;
  status: string;
  isRefundDue: boolean;
}

export interface EmdRefundSummary {
  workOrderNo?: string | null;
  agencyName?: string | null;
  workEmdFee: number;
  totalToRefund: number;
  hasRegisterEntries: boolean;
  entries: EmdRefundEntry[];
}

export interface ActiveWorkOrderItem {
  id: string;
  workOrderMemoNumber: string | null;
  workOrderMemoDate: string | null;
  isDelivered: boolean;
  agencyName: string;
  biddingAmount: number | null;
  emdAmount: number;
  workStatus: string;
  tenderStatus: string;
  workslno: number | null;
  nitMemoNumber: number | null;
  nitMemoDate: string | null;
  activityDescription: string;
  activityCode: string;
  schemeName: string;
  paymentCount: number;
}

export interface CancelledWorkOrderItem {
  id: string;
  workOrderId: string;
  cancelReason: string;
  cancelDate: string;
  cancelledByName: string;
  remarks: string | null;
  documents: string | null;
  status: string;
  nitMemoNumber: number | null;
  nitMemoDate: string | null;
  workslno: number | null;
  activityDescription: string;
  schemeName: string;
  emdRefund: EmdRefundSummary;
}

interface CancelWorkOrderClientProps {
  initialWorkOrders: ActiveWorkOrderItem[];
  initialCancellations: CancelledWorkOrderItem[];
}

const CANCELLATION_REASONS = [
  "Site Dispute",
  "Fund Not Received for Long Time",
  "As per Resolution",
  "Contractor Performance Issues",
  "Budget Constraints",
  "Project Scope Changes",
  "Force Majeure",
  "Regulatory Compliance Issues",
  "Other",
] as const;

const WORK_STATUS_LABELS: Record<string, string> = {
  workorder: "Work Order Issued",
  yettostart: "Yet to Start",
  workinprogress: "Work in Progress",
};

function formatCurrency(amount: number | null): string {
  if (amount == null) return "—";
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(amount);
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatWorkOrderNo(
  memoNo: string | null,
  memoDate: string | null
): string {
  if (!memoNo) return "—";
  if (!memoDate) return memoNo;
  return `${memoNo}/${gpcode}/${new Date(memoDate).getFullYear()}`;
}

function getNitKey(
  nitMemoNumber: number | null,
  nitMemoDate: string | null
): string | null {
  if (nitMemoNumber == null) return null;
  const year = nitMemoDate ? new Date(nitMemoDate).getFullYear() : null;
  return year != null
    ? `${nitMemoNumber}/${gpcode}/${year}`
    : `${nitMemoNumber}/${gpcode}`;
}

export function CancelWorkOrderClient({
  initialWorkOrders,
  initialCancellations,
}: CancelWorkOrderClientProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [fundFilter, setFundFilter] = useState("all");
  const [nitFilter, setNitFilter] = useState("all");
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const [selectedOrder, setSelectedOrder] =
    useState<ActiveWorkOrderItem | null>(null);

  const [cancelReason, setCancelReason] = useState("");
  const [customReason, setCustomReason] = useState("");
  const [resolutionNo, setResolutionNo] = useState("");
  const [resolutionDate, setResolutionDate] = useState("");
  const [cancelDate, setCancelDate] = useState(getTodayDateString());
  const [remarks, setRemarks] = useState("");
  const [releaseForRetender, setReleaseForRetender] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [emdRefundDialogData, setEmdRefundDialogData] =
    useState<EmdRefundSummary | null>(null);

  const paymentBlockedCount = useMemo(
    () => initialWorkOrders.filter((wo) => wo.paymentCount > 0).length,
    [initialWorkOrders]
  );

  const totalPendingEmdRefund = useMemo(
    () =>
      initialCancellations.reduce(
        (sum, item) => sum + (item.emdRefund?.totalToRefund ?? 0),
        0
      ),
    [initialCancellations]
  );

  const fundOptions = useMemo(() => {
    const set = new Set<string>();
    initialWorkOrders.forEach((wo) => {
      if (wo.schemeName.trim()) set.add(wo.schemeName.trim());
    });
    initialCancellations.forEach((c) => {
      if (c.schemeName.trim()) set.add(c.schemeName.trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [initialWorkOrders, initialCancellations]);

  const nitOptions = useMemo(() => {
    const map = new Map<string, { label: string; memoNumber: number; year: number }>();

    const addItem = (item: {
      schemeName: string;
      nitMemoNumber: number | null;
      nitMemoDate: string | null;
    }) => {
      if (fundFilter !== "all" && item.schemeName.trim() !== fundFilter) return;
      const key = getNitKey(item.nitMemoNumber, item.nitMemoDate);
      if (!key || item.nitMemoNumber == null) return;
      if (!map.has(key)) {
        const year = item.nitMemoDate
          ? new Date(item.nitMemoDate).getFullYear()
          : 0;
        map.set(key, {
          label: key,
          memoNumber: item.nitMemoNumber,
          year,
        });
      }
    };

    initialWorkOrders.forEach(addItem);
    initialCancellations.forEach(addItem);

    return Array.from(map.values()).sort((a, b) => {
      if (b.year !== a.year) return b.year - a.year;
      return b.memoNumber - a.memoNumber;
    });
  }, [initialWorkOrders, initialCancellations, fundFilter]);

  const handleFundFilterChange = (value: string) => {
    setFundFilter(value);
    if (value !== "all" && nitFilter !== "all") {
      const stillExists =
        initialWorkOrders.some(
          (wo) =>
            wo.schemeName.trim() === value &&
            getNitKey(wo.nitMemoNumber, wo.nitMemoDate) === nitFilter
        ) ||
        initialCancellations.some(
          (c) =>
            c.schemeName.trim() === value &&
            getNitKey(c.nitMemoNumber, c.nitMemoDate) === nitFilter
        );
      if (!stillExists) {
        setNitFilter("all");
      }
    }
  };

  const clearFilters = () => {
    setFundFilter("all");
    setNitFilter("all");
    setSearchQuery("");
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const hasActiveFilters =
    fundFilter !== "all" || nitFilter !== "all" || Boolean(normalizedQuery);

  const filteredActiveOrders = useMemo(() => {
    return initialWorkOrders.filter((order) => {
      if (fundFilter !== "all" && order.schemeName.trim() !== fundFilter) {
        return false;
      }

      const nitKey = getNitKey(order.nitMemoNumber, order.nitMemoDate);
      if (nitFilter !== "all" && nitKey !== nitFilter) {
        return false;
      }

      if (!normalizedQuery) return true;

      const woNo = formatWorkOrderNo(
        order.workOrderMemoNumber,
        order.workOrderMemoDate
      ).toLowerCase();
      const nitNo = nitKey ? nitKey.toLowerCase() : "";
      return (
        woNo.includes(normalizedQuery) ||
        nitNo.includes(normalizedQuery) ||
        order.agencyName.toLowerCase().includes(normalizedQuery) ||
        order.activityDescription.toLowerCase().includes(normalizedQuery) ||
        order.activityCode.toLowerCase().includes(normalizedQuery) ||
        order.schemeName.toLowerCase().includes(normalizedQuery) ||
        order.id.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [initialWorkOrders, fundFilter, nitFilter, normalizedQuery]);

  const filteredCancellations = useMemo(() => {
    return initialCancellations.filter((item) => {
      if (fundFilter !== "all" && item.schemeName.trim() !== fundFilter) {
        return false;
      }

      const nitKey = getNitKey(item.nitMemoNumber, item.nitMemoDate);
      if (nitFilter !== "all" && nitKey !== nitFilter) {
        return false;
      }

      if (!normalizedQuery) return true;

      const nitNo = nitKey ? nitKey.toLowerCase() : "";
      return (
        nitNo.includes(normalizedQuery) ||
        item.cancelReason.toLowerCase().includes(normalizedQuery) ||
        item.activityDescription.toLowerCase().includes(normalizedQuery) ||
        (item.remarks ?? "").toLowerCase().includes(normalizedQuery) ||
        item.cancelledByName.toLowerCase().includes(normalizedQuery) ||
        item.schemeName.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [initialCancellations, fundFilter, nitFilter, normalizedQuery]);

  const resetForm = () => {
    setSelectedOrder(null);
    setCancelReason("");
    setCustomReason("");
    setResolutionNo("");
    setResolutionDate("");
    setCancelDate(getTodayDateString());
    setRemarks("");
    setReleaseForRetender(false);
    setSelectedFile(null);
    setIsLoading(false);
  };

  const handleDialogOpenChange = (open: boolean) => {
    if (!open && !isLoading) {
      setIsDialogOpen(false);
      resetForm();
    }
  };

  const handleCancelClick = (order: ActiveWorkOrderItem) => {
    setSelectedOrder(order);
    setCancelDate(getTodayDateString());
    setIsDialogOpen(true);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] ?? null;
    setSelectedFile(file);
  };

  const uploadFile = async (file: File): Promise<string> => {
    const formData = new FormData();
    formData.append("file", file);
    formData.append("folder", "work-order-cancellations");

    const response = await fetch("/api/upload", {
      method: "POST",
      body: formData,
    });

    const data = await response.json();

    if (!response.ok || data.success === false) {
      throw new Error(data.error || "File upload failed");
    }

    const uploadedUrl = data.fileUrl || data.secureUrl || data.url;
    if (!uploadedUrl) {
      throw new Error("Upload succeeded but no file URL was returned");
    }

    return uploadedUrl;
  };

  const handleCancelWorkOrder = async () => {
    if (!selectedOrder) {
      toast.error("No work order selected");
      return;
    }

    if (!cancelReason.trim()) {
      toast.error("Please select a cancellation reason");
      return;
    }

    if (cancelReason === "Other" && !customReason.trim()) {
      toast.error("Please specify the reason when selecting Other");
      return;
    }

    if (cancelReason === "As per Resolution" && !resolutionNo.trim()) {
      toast.error("Please enter the Resolution Number");
      return;
    }

    setIsLoading(true);

    try {
      let documentUrl = "";

      if (selectedFile) {
        try {
          documentUrl = await uploadFile(selectedFile);
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : "Failed to upload supporting document";
          toast.error(msg);
          setIsLoading(false);
          return;
        }
      }

      const response = await fetch("/api/work-orders/cancel", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          workOrderId: selectedOrder.id,
          cancelReason,
          customReason: customReason.trim() || undefined,
          resolutionNo: resolutionNo.trim() || undefined,
          resolutionDate: resolutionDate || undefined,
          cancelDate: cancelDate || undefined,
          remarks: remarks.trim() || undefined,
          documents: documentUrl || undefined,
          releaseForRetender,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || result.message || "Failed to cancel work order"
        );
      }

      toast.success("Work order cancelled successfully");
      setIsDialogOpen(false);
      if (result.emdRefund) {
        setEmdRefundDialogData(result.emdRefund);
      }
      resetForm();
      router.refresh();
    } catch (error: unknown) {
      const errorMessage =
        error instanceof Error
          ? error.message
          : "Failed to cancel work order";
      toast.error(errorMessage);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto py-6 px-4 space-y-6">
      {/* Header Card */}
      <Card className="shadow-lg border-0">
        <CardHeader className="bg-gradient-to-r from-red-50 via-orange-50 to-slate-50 border-b">
          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="h-10 w-10 rounded-lg bg-red-600 flex items-center justify-center shrink-0">
                <Ban className="h-5 w-5 text-white" />
              </div>
              <div>
                <CardTitle className="text-2xl font-bold text-slate-800">
                  Cancel Work Orders
                </CardTitle>
                <p className="text-sm text-muted-foreground mt-1">
                  Cancel issued work orders due to site dispute, fund not
                  received for long time, resolution, or other reasons
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2">
              <UnrefundedEmdPrintButton
                cancellations={filteredCancellations}
                fundFilter={fundFilter}
                nitFilter={nitFilter}
              />
              <Button asChild variant="outline" size="sm">
                <Link href="/admindashboard/manage-tender/cancel-tender">
                  Cancel Tenders
                </Link>
              </Button>
              <Button asChild variant="outline" size="sm">
                <Link href="/admindashboard/manage-tender/tender-status-report">
                  Tender Status Report
                </Link>
              </Button>
            </div>
          </div>
        </CardHeader>
      </Card>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="border-l-4 border-orange-500 shadow-sm">
          <CardContent className="flex items-center gap-4 p-5">
            <FileText className="h-6 w-6 text-orange-600 shrink-0" />
            <div>
              <p className="text-sm text-muted-foreground">
                Active Work Orders
              </p>
              <h2 className="text-2xl font-bold">{initialWorkOrders.length}</h2>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-red-600 shadow-sm">
          <CardContent className="flex items-center gap-4 p-5">
            <FileX className="h-6 w-6 text-red-600 shrink-0" />
            <div>
              <p className="text-sm text-muted-foreground">
                Cancelled Work Orders
              </p>
              <h2 className="text-2xl font-bold">
                {initialCancellations.length}
              </h2>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-blue-600 shadow-sm">
          <CardContent className="flex items-center gap-4 p-5">
            <IndianRupee className="h-6 w-6 text-blue-600 shrink-0" />
            <div>
              <p className="text-sm text-muted-foreground">
                EMD Pending Refund
              </p>
              <h2 className="text-2xl font-bold text-blue-700">
                {formatCurrency(totalPendingEmdRefund)}
              </h2>
            </div>
          </CardContent>
        </Card>

        <Card className="border-l-4 border-amber-500 shadow-sm">
          <CardContent className="flex items-center gap-4 p-5">
            <ShieldAlert className="h-6 w-6 text-amber-600 shrink-0" />
            <div>
              <p className="text-sm text-muted-foreground">
                Locked (Payments Recorded)
              </p>
              <h2 className="text-2xl font-bold">{paymentBlockedCount}</h2>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Main Tabbed Card */}
      <Card className="shadow-lg border-0 overflow-hidden">
        <CardHeader className="bg-slate-50 border-b">
          <div className="flex flex-col gap-4">
            <CardTitle className="text-lg font-semibold text-slate-800">
              Work Order Cancellation Management
            </CardTitle>
            <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center gap-3">
              {/* Fund Filter */}
              <Select value={fundFilter} onValueChange={handleFundFilterChange}>
                <SelectTrigger className="w-full sm:w-[200px] bg-white">
                  <SelectValue placeholder="All Funds" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All Funds</SelectItem>
                  {fundOptions.map((fund) => (
                    <SelectItem key={fund} value={fund}>
                      {fund}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* NIT Filter */}
              <Select value={nitFilter} onValueChange={setNitFilter}>
                <SelectTrigger className="w-full sm:w-[200px] bg-white">
                  <SelectValue placeholder="All NITs" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All NITs</SelectItem>
                  {nitOptions.map((nit) => (
                    <SelectItem key={nit.label} value={nit.label}>
                      {nit.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              {/* Search */}
              <div className="relative flex-1 min-w-[220px] sm:max-w-sm">
                <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search WO no, NIT, agency, work..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 bg-white"
                />
              </div>

              {hasActiveFilters && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={clearFilters}
                  className="text-slate-600 hover:text-slate-900"
                >
                  <X className="mr-1 h-4 w-4" />
                  Clear Filters
                </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent className="p-0">
          <Tabs defaultValue="active">
            <TabsList className="w-full bg-slate-100 rounded-none border-b h-auto p-0">
              <TabsTrigger
                value="active"
                className="flex-1 rounded-none py-3 data-[state=active]:bg-white data-[state=active]:text-orange-700 data-[state=active]:shadow-sm"
              >
                Active Work Orders
                <Badge className="ml-2 bg-orange-600 hover:bg-orange-700 text-white">
                  {filteredActiveOrders.length}
                </Badge>
              </TabsTrigger>
              <TabsTrigger
                value="cancelled"
                className="flex-1 rounded-none py-3 data-[state=active]:bg-white data-[state=active]:text-red-700 data-[state=active]:shadow-sm"
              >
                Cancelled History
                <Badge variant="destructive" className="ml-2">
                  {filteredCancellations.length}
                </Badge>
              </TabsTrigger>
            </TabsList>

            {/* Active Work Orders */}
            <TabsContent value="active" className="m-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-slate-50">
                    <TableRow>
                      <TableHead className="w-12 text-center">#</TableHead>
                      <TableHead className="min-w-[160px]">
                        NIT Details
                      </TableHead>
                      <TableHead className="min-w-[140px]">
                        Work Order No
                      </TableHead>
                      <TableHead className="min-w-[240px]">
                        Work Description
                      </TableHead>
                      <TableHead className="min-w-[160px]">Agency</TableHead>
                      <TableHead className="min-w-[130px]">Status</TableHead>
                      <TableHead className="min-w-[110px]">
                        Issue Date
                      </TableHead>
                      <TableHead className="min-w-[120px] text-right">
                        Amount
                      </TableHead>
                      <TableHead className="min-w-[140px] text-right">
                        Action
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredActiveOrders.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={9} className="text-center py-12">
                          <div className="flex flex-col items-center gap-2 text-muted-foreground">
                            <CheckCircle2 className="h-10 w-10 opacity-40" />
                            <p className="font-medium">
                              No active work orders found
                            </p>
                            <p className="text-sm">
                              {hasActiveFilters
                                ? "Try adjusting your fund, NIT, or search filters"
                                : "There are no eligible work orders to cancel"}
                            </p>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredActiveOrders.map((order, index) => (
                        <TableRow
                          key={order.id}
                          className="hover:bg-slate-50/60"
                        >
                          <TableCell className="text-center text-slate-600 font-medium">
                            {index + 1}
                          </TableCell>
                          <TableCell>
                            {order.nitMemoNumber != null ? (
                              <div className="space-y-0.5">
                                <p className="font-semibold text-primary text-sm">
                                  {order.nitMemoNumber}/{gpcode}/
                                  {order.nitMemoDate
                                    ? new Date(order.nitMemoDate).getFullYear()
                                    : ""}
                                </p>
                                {order.nitMemoDate && (
                                  <p className="text-xs text-muted-foreground">
                                    {formatDate(new Date(order.nitMemoDate))}
                                  </p>
                                )}
                                {order.workslno != null && (
                                  <Badge
                                    variant="outline"
                                    className="text-[11px] px-1.5 py-0"
                                  >
                                    Work No {order.workslno}
                                  </Badge>
                                )}
                              </div>
                            ) : (
                              "—"
                            )}
                          </TableCell>
                          <TableCell className="font-semibold text-orange-700 text-sm">
                            {formatWorkOrderNo(
                              order.workOrderMemoNumber,
                              order.workOrderMemoDate
                            )}
                          </TableCell>
                          <TableCell className="max-w-[260px]">
                            <p
                              className="text-sm line-clamp-2"
                              title={order.activityDescription}
                            >
                              {order.activityDescription || "—"}
                            </p>
                            {order.schemeName && (
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {order.schemeName}
                              </p>
                            )}
                          </TableCell>
                          <TableCell className="text-sm font-medium">
                            {order.agencyName}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant="secondary"
                              className="bg-amber-100 text-amber-800 hover:bg-amber-100"
                            >
                              {WORK_STATUS_LABELS[order.workStatus] ??
                                order.workStatus}
                            </Badge>
                          </TableCell>
                          <TableCell className="text-sm text-muted-foreground">
                            {order.workOrderMemoDate
                              ? formatDate(new Date(order.workOrderMemoDate))
                              : "—"}
                          </TableCell>
                          <TableCell className="text-right font-medium text-sm">
                            {formatCurrency(order.biddingAmount)}
                          </TableCell>
                          <TableCell className="text-right">
                            {order.paymentCount > 0 ? (
                              <Badge
                                variant="outline"
                                className="text-amber-700 border-amber-300 bg-amber-50"
                                title="Cannot cancel: payment records already exist"
                              >
                                Payment Exists
                              </Badge>
                            ) : (
                              <Button
                                variant="destructive"
                                size="sm"
                                onClick={() => handleCancelClick(order)}
                              >
                                Cancel Order
                              </Button>
                            )}
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>

            {/* Cancelled Work Orders History */}
            <TabsContent value="cancelled" className="m-0">
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader className="bg-red-50/70">
                    <TableRow>
                      <TableHead className="w-12 text-center">#</TableHead>
                      <TableHead className="min-w-[110px]">
                        Cancel Date
                      </TableHead>
                      <TableHead className="min-w-[150px]">
                        NIT Details
                      </TableHead>
                      <TableHead className="min-w-[220px]">
                        Work Description
                      </TableHead>
                      <TableHead className="min-w-[170px]">Reason</TableHead>
                      <TableHead className="min-w-[160px]">
                        EMD to Refund
                      </TableHead>
                      <TableHead className="min-w-[240px]">
                        Details / Remarks
                      </TableHead>
                      <TableHead className="min-w-[120px]">
                        Cancelled By
                      </TableHead>
                      <TableHead className="min-w-[110px]">Document</TableHead>
                      <TableHead className="min-w-[100px]">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {filteredCancellations.length === 0 ? (
                      <TableRow>
                        <TableCell colSpan={10} className="text-center py-12">
                          <div className="flex flex-col items-center gap-2 text-muted-foreground">
                            <AlertCircle className="h-10 w-10 opacity-40" />
                            <p className="font-medium">
                              No cancelled work orders
                            </p>
                            <p className="text-sm">
                              {hasActiveFilters
                                ? "Try adjusting your fund, NIT, or search filters"
                                : "Cancelled work orders will appear here"}
                            </p>
                          </div>
                        </TableCell>
                      </TableRow>
                    ) : (
                      filteredCancellations.map((item, index) => (
                        <TableRow
                          key={item.id}
                          className="hover:bg-slate-50/60"
                        >
                          <TableCell className="text-center text-slate-600 font-medium">
                            {index + 1}
                          </TableCell>
                          <TableCell className="text-sm whitespace-nowrap">
                            {formatDate(new Date(item.cancelDate))}
                          </TableCell>
                          <TableCell>
                            {item.nitMemoNumber != null ? (
                              <div className="space-y-0.5">
                                <p className="font-semibold text-primary text-sm">
                                  {item.nitMemoNumber}/{gpcode}/
                                  {item.nitMemoDate
                                    ? new Date(item.nitMemoDate).getFullYear()
                                    : ""}
                                </p>
                                {item.workslno != null && (
                                  <Badge
                                    variant="outline"
                                    className="text-[11px] px-1.5 py-0"
                                  >
                                    Work No {item.workslno}
                                  </Badge>
                                )}
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                N/A
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="max-w-[240px]">
                            <p
                              className="text-sm line-clamp-2"
                              title={item.activityDescription}
                            >
                              {item.activityDescription || "—"}
                            </p>
                            {item.schemeName && (
                              <p className="text-xs text-muted-foreground mt-0.5">
                                {item.schemeName}
                              </p>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant="destructive" className="font-medium">
                              {item.cancelReason}
                            </Badge>
                          </TableCell>
                          <TableCell>
                            {item.emdRefund.hasRegisterEntries ? (
                              item.emdRefund.totalToRefund > 0 ? (
                                <div className="space-y-1">
                                  <p className="font-semibold text-blue-700 text-sm">
                                    {formatCurrency(
                                      item.emdRefund.totalToRefund
                                    )}
                                  </p>
                                  <div className="flex flex-wrap items-center gap-1">
                                    <Badge
                                      variant="outline"
                                      className="text-[11px] bg-blue-50 text-blue-700 border-blue-200"
                                    >
                                      Refund Due
                                    </Badge>
                                    <Link
                                      href={
                                        item.emdRefund.entries.filter(
                                          (e) => e.isRefundDue
                                        ).length === 1
                                          ? `/admindashboard/register/earnest-money/payment/${
                                              item.emdRefund.entries.find(
                                                (e) => e.isRefundDue
                                              )!.id
                                            }`
                                          : "/admindashboard/register/earnest-money"
                                      }
                                      className="text-xs text-blue-600 hover:underline inline-flex items-center gap-0.5"
                                    >
                                      Refund
                                      <ExternalLink className="h-3 w-3" />
                                    </Link>
                                  </div>
                                </div>
                              ) : (
                                <Badge
                                  variant="outline"
                                  className="text-[11px] bg-green-50 text-green-700 border-green-200"
                                >
                                  Settled / Refunded
                                </Badge>
                              )
                            ) : item.emdRefund.workEmdFee > 0 ? (
                              <div className="space-y-1">
                                <p className="font-semibold text-amber-700 text-sm">
                                  {formatCurrency(item.emdRefund.workEmdFee)}
                                </p>
                                <div className="flex flex-wrap items-center gap-1">
                                  <Badge
                                    variant="outline"
                                    className="text-[11px] bg-amber-50 text-amber-700 border-amber-200"
                                  >
                                    No Register Entry
                                  </Badge>
                                  <Link
                                    href="/admindashboard/register/earnest-money"
                                    className="text-xs text-blue-600 hover:underline inline-flex items-center gap-0.5"
                                  >
                                    Register
                                    <ExternalLink className="h-3 w-3" />
                                  </Link>
                                </div>
                              </div>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                —
                              </span>
                            )}
                          </TableCell>
                          <TableCell className="max-w-[260px] text-xs text-slate-700">
                            {item.remarks || "—"}
                          </TableCell>
                          <TableCell className="text-sm">
                            {item.cancelledByName}
                          </TableCell>
                          <TableCell>
                            {item.documents ? (
                              <a
                                href={item.documents}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-sm text-blue-600 hover:underline"
                              >
                                View
                                <ExternalLink className="h-3.5 w-3.5" />
                              </a>
                            ) : (
                              <span className="text-xs text-muted-foreground">
                                None
                              </span>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge
                              variant={
                                item.status === "APPROVED"
                                  ? "destructive"
                                  : "secondary"
                              }
                            >
                              {item.status === "APPROVED"
                                ? "Cancelled"
                                : item.status}
                            </Badge>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </TabsContent>
          </Tabs>
        </CardContent>
      </Card>

      {/* Cancel Work Order Dialog */}
      <Dialog open={isDialogOpen} onOpenChange={handleDialogOpenChange}>
        <DialogContent className="sm:max-w-[560px] max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-red-700">
              <Ban className="h-5 w-5" />
              Cancel Work Order
            </DialogTitle>
            <DialogDescription>
              Record the official reason and supporting resolution or document
              to cancel this work order.
            </DialogDescription>
          </DialogHeader>

          {selectedOrder && (
            <div className="rounded-md bg-slate-50 border p-3 text-sm space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-semibold text-orange-700">
                  WO:{" "}
                  {formatWorkOrderNo(
                    selectedOrder.workOrderMemoNumber,
                    selectedOrder.workOrderMemoDate
                  )}
                </span>
                <span className="font-medium text-slate-700">
                  {formatCurrency(selectedOrder.biddingAmount)}
                </span>
              </div>
              <p className="text-slate-600">
                <strong>Agency:</strong> {selectedOrder.agencyName}
              </p>
              <p className="text-blue-700">
                <strong>EMD Amount to Refund:</strong>{" "}
                {formatCurrency(selectedOrder.emdAmount)}
              </p>
              {selectedOrder.activityDescription && (
                <p className="text-slate-600 line-clamp-2">
                  <strong>Work:</strong> {selectedOrder.activityDescription}
                </p>
              )}
            </div>
          )}

          <div className="space-y-4 py-2">
            <div className="space-y-2">
              <Label htmlFor="cancelReason">
                Cancellation Reason <span className="text-red-500">*</span>
              </Label>
              <Select value={cancelReason} onValueChange={setCancelReason}>
                <SelectTrigger id="cancelReason">
                  <SelectValue placeholder="Select a cancellation reason" />
                </SelectTrigger>
                <SelectContent>
                  {CANCELLATION_REASONS.map((reason) => (
                    <SelectItem key={reason} value={reason}>
                      {reason}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {cancelReason === "Other" && (
              <div className="space-y-2">
                <Label htmlFor="customReason">
                  Specify Reason <span className="text-red-500">*</span>
                </Label>
                <Input
                  id="customReason"
                  value={customReason}
                  onChange={(e) => setCustomReason(e.target.value)}
                  placeholder="Enter specific reason for cancellation"
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="resolutionNo">
                  Resolution No.{" "}
                  {cancelReason === "As per Resolution" ? (
                    <span className="text-red-500">*</span>
                  ) : (
                    <span className="text-xs text-muted-foreground">
                      (optional)
                    </span>
                  )}
                </Label>
                <Input
                  id="resolutionNo"
                  value={resolutionNo}
                  onChange={(e) => setResolutionNo(e.target.value)}
                  placeholder="e.g. Res. No. 12/2026"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="resolutionDate">
                  Resolution Date{" "}
                  <span className="text-xs text-muted-foreground">
                    (optional)
                  </span>
                </Label>
                <Input
                  id="resolutionDate"
                  type="date"
                  value={resolutionDate}
                  onChange={(e) => setResolutionDate(e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-2">
              <Label htmlFor="cancelDate">Cancellation Date</Label>
              <Input
                id="cancelDate"
                type="date"
                value={cancelDate}
                onChange={(e) => setCancelDate(e.target.value)}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="remarks">Additional Remarks</Label>
              <Textarea
                id="remarks"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Enter details about site dispute, pending fund status, resolution details, or other remarks..."
                rows={3}
              />
            </div>

            <div className="space-y-2">
              <Label htmlFor="document">
                Supporting Document{" "}
                <span className="text-xs text-muted-foreground">
                  (Resolution copy / report — PDF, JPG, PNG, WEBP)
                </span>
              </Label>
              <Input
                id="document"
                type="file"
                onChange={handleFileChange}
                accept=".pdf,.jpg,.jpeg,.png,.webp"
              />
              {selectedFile && (
                <p className="text-xs text-muted-foreground">
                  Selected file: {selectedFile.name} (
                  {(selectedFile.size / 1024).toFixed(1)} KB)
                </p>
              )}
            </div>

            <div className="flex items-start space-x-2 rounded-md border p-3 bg-amber-50/60">
              <Checkbox
                id="releaseForRetender"
                checked={releaseForRetender}
                onCheckedChange={(checked) =>
                  setReleaseForRetender(checked === true)
                }
              />
              <div className="grid gap-0.5 leading-none">
                <Label
                  htmlFor="releaseForRetender"
                  className="text-sm font-medium cursor-pointer"
                >
                  Release work back to Approved Action Plan for re-tender
                </Label>
                <p className="text-xs text-muted-foreground">
                  Unmarks the action plan as published so it can be included in
                  a future NIT if needed.
                </p>
              </div>
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => handleDialogOpenChange(false)}
              disabled={isLoading}
            >
              Close
            </Button>
            <Button
              variant="destructive"
              onClick={handleCancelWorkOrder}
              disabled={isLoading}
            >
              {isLoading ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Cancelling...
                </>
              ) : (
                "Confirm Cancellation"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Post-Cancellation EMD Refund Summary Dialog */}
      <Dialog
        open={emdRefundDialogData !== null}
        onOpenChange={(open) => {
          if (!open) setEmdRefundDialogData(null);
        }}
      >
        <DialogContent className="sm:max-w-[540px]">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-blue-700">
              <IndianRupee className="h-5 w-5" />
              EMD Amount to Refund
            </DialogTitle>
            <DialogDescription>
              The work order has been cancelled. Review the Earnest Money Deposit
              (EMD) amount due for refund below.
            </DialogDescription>
          </DialogHeader>

          {emdRefundDialogData && (
            <div className="space-y-4 py-2">
              <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 flex items-center justify-between gap-4">
                <div>
                  <p className="text-xs font-medium uppercase tracking-wide text-blue-700">
                    Total EMD to Refund
                  </p>
                  {emdRefundDialogData.workOrderNo && (
                    <p className="text-xs text-slate-600 mt-0.5">
                      WO: {emdRefundDialogData.workOrderNo}
                      {emdRefundDialogData.agencyName
                        ? ` • ${emdRefundDialogData.agencyName}`
                        : ""}
                    </p>
                  )}
                </div>
                <p className="text-2xl font-bold text-blue-800">
                  {formatCurrency(emdRefundDialogData.totalToRefund)}
                </p>
              </div>

              {emdRefundDialogData.hasRegisterEntries ? (
                <div className="space-y-2">
                  <p className="text-sm font-medium text-slate-700">
                    Earnest Money Register Entries
                  </p>
                  <div className="rounded-md border divide-y">
                    {emdRefundDialogData.entries.map((entry) => (
                      <div
                        key={entry.id}
                        className="flex items-center justify-between gap-3 p-3 text-sm"
                      >
                        <div className="min-w-0">
                          <p className="font-medium truncate">
                            {entry.agencyName}
                          </p>
                          <div className="flex items-center gap-2 mt-0.5">
                            <span className="font-semibold text-slate-800">
                              {formatCurrency(entry.amount)}
                            </span>
                            <Badge
                              variant="outline"
                              className={
                                entry.isRefundDue
                                  ? "text-[11px] bg-blue-50 text-blue-700 border-blue-200"
                                  : "text-[11px] bg-green-50 text-green-700 border-green-200"
                              }
                            >
                              {entry.status.replace("_", " ")}
                            </Badge>
                          </div>
                        </div>
                        {entry.isRefundDue && (
                          <Button asChild size="sm" variant="outline">
                            <Link
                              href={`/admindashboard/register/earnest-money/payment/${entry.id}`}
                            >
                              Process Refund
                              <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
                            </Link>
                          </Button>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="rounded-md border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                  No Earnest Money Register entry was found for this work. The
                  base tender EMD amount is{" "}
                  <strong>
                    {formatCurrency(emdRefundDialogData.workEmdFee)}
                  </strong>
                  . Please record/refund it from the Earnest Money Register if
                  received.
                </div>
              )}
            </div>
          )}

          <DialogFooter>
            <Button asChild variant="outline">
              <Link href="/admindashboard/register/earnest-money">
                Open EMD Register
                <ExternalLink className="ml-1.5 h-3.5 w-3.5" />
              </Link>
            </Button>
            <Button onClick={() => setEmdRefundDialogData(null)}>Done</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
