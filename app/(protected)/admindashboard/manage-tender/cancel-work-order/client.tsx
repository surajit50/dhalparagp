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
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  ExternalLink,
  FileText,
  FileX,
  Loader2,
  Search,
  ShieldAlert,
} from "lucide-react";

export interface ActiveWorkOrderItem {
  id: string;
  workOrderMemoNumber: string | null;
  workOrderMemoDate: string | null;
  isDelivered: boolean;
  agencyName: string;
  biddingAmount: number | null;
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

export function CancelWorkOrderClient({
  initialWorkOrders,
  initialCancellations,
}: CancelWorkOrderClientProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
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

  const paymentBlockedCount = useMemo(
    () => initialWorkOrders.filter((wo) => wo.paymentCount > 0).length,
    [initialWorkOrders]
  );

  const normalizedQuery = searchQuery.trim().toLowerCase();

  const filteredActiveOrders = useMemo(() => {
    if (!normalizedQuery) return initialWorkOrders;
    return initialWorkOrders.filter((order) => {
      const woNo = formatWorkOrderNo(
        order.workOrderMemoNumber,
        order.workOrderMemoDate
      ).toLowerCase();
      const nitNo =
        order.nitMemoNumber != null
          ? `${order.nitMemoNumber}/${gpcode}`.toLowerCase()
          : "";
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
  }, [initialWorkOrders, normalizedQuery]);

  const filteredCancellations = useMemo(() => {
    if (!normalizedQuery) return initialCancellations;
    return initialCancellations.filter((item) => {
      const nitNo =
        item.nitMemoNumber != null
          ? `${item.nitMemoNumber}/${gpcode}`.toLowerCase()
          : "";
      return (
        nitNo.includes(normalizedQuery) ||
        item.cancelReason.toLowerCase().includes(normalizedQuery) ||
        item.activityDescription.toLowerCase().includes(normalizedQuery) ||
        (item.remarks ?? "").toLowerCase().includes(normalizedQuery) ||
        item.cancelledByName.toLowerCase().includes(normalizedQuery) ||
        item.schemeName.toLowerCase().includes(normalizedQuery)
      );
    });
  }, [initialCancellations, normalizedQuery]);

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
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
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
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
            <CardTitle className="text-lg font-semibold text-slate-800">
              Work Order Cancellation Management
            </CardTitle>
            <div className="relative w-full sm:w-80">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder="Search WO no, NIT, agency, work..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 bg-white"
              />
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
                              {normalizedQuery
                                ? "Try adjusting your search query"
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
                        <TableCell colSpan={9} className="text-center py-12">
                          <div className="flex flex-col items-center gap-2 text-muted-foreground">
                            <AlertCircle className="h-10 w-10 opacity-40" />
                            <p className="font-medium">
                              No cancelled work orders
                            </p>
                            <p className="text-sm">
                              {normalizedQuery
                                ? "Try adjusting your search query"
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
    </div>
  );
}
