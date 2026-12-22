import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { auth } from "@/auth";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { gpcode } from "@/constants/gpinfor";
import {
  getEffectiveRegisterStatus,
  mapRegisterStatusToLegacyStatus,
} from "@/lib/earnest-money-utils";

const CancelWorkOrderSchema = z.object({
  workOrderId: z.string().min(1, "Work order ID is required"),
  cancelReason: z.string().trim().min(1, "Cancellation reason is required"),
  customReason: z.string().trim().optional(),
  resolutionNo: z.string().trim().optional(),
  resolutionDate: z.string().trim().optional(),
  cancelDate: z.string().trim().optional(),
  remarks: z.string().trim().optional(),
  documents: z.string().trim().optional(),
  releaseForRetender: z.boolean().optional().default(false),
});

export async function POST(request: Request) {
  try {
    const session = await auth();
    const cancelledById = session?.user?.id;

    if (!cancelledById) {
      return NextResponse.json(
        { error: "Unauthorized", message: "Unauthorized" },
        { status: 401 }
      );
    }

    if (!["admin", "superadmin"].includes(session.user.role)) {
      return NextResponse.json(
        { error: "Forbidden", message: "Only administrators can cancel work orders" },
        { status: 403 }
      );
    }

    const body = await request.json();
    const parsed = CancelWorkOrderSchema.safeParse(body);

    if (!parsed.success) {
      const errorMessage =
        parsed.error.issues.map((issue) => issue.message).join(", ") ||
        "Invalid request data";
      return NextResponse.json(
        { error: errorMessage, message: errorMessage },
        { status: 400 }
      );
    }

    const {
      workOrderId,
      cancelReason,
      customReason,
      resolutionNo,
      resolutionDate,
      cancelDate,
      remarks,
      documents,
      releaseForRetender,
    } = parsed.data;

    if (cancelReason === "Other" && !customReason) {
      return NextResponse.json(
        {
          error: "Please specify the cancellation reason when selecting Other",
          message: "Please specify the cancellation reason when selecting Other",
        },
        { status: 400 }
      );
    }

    if (cancelReason === "As per Resolution" && !resolutionNo) {
      return NextResponse.json(
        {
          error: "Please enter the Resolution Number",
          message: "Please enter the Resolution Number",
        },
        { status: 400 }
      );
    }

    let parsedCancelDate = new Date();
    if (cancelDate) {
      const d = new Date(cancelDate);
      if (Number.isNaN(d.getTime())) {
        return NextResponse.json(
          { error: "Invalid cancellation date", message: "Invalid cancellation date" },
          { status: 400 }
        );
      }
      parsedCancelDate = d;
    }

    let formattedResolutionDate = "";
    if (resolutionDate) {
      const rd = new Date(resolutionDate);
      if (Number.isNaN(rd.getTime())) {
        return NextResponse.json(
          { error: "Invalid resolution date", message: "Invalid resolution date" },
          { status: 400 }
        );
      }
      formattedResolutionDate = rd.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "2-digit",
        year: "numeric",
      });
    }

    const workOrderDetail = await db.workorderdetails.findUnique({
      where: { id: workOrderId },
      include: {
        awardofcontractdetails: true,
        Bidagency: {
          include: {
            agencydetails: true,
            WorksDetail: {
              include: {
                nitDetails: true,
                ApprovedActionPlanDetails: true,
                paymentDetails: {
                  select: { id: true },
                },
                biddingAgencies: {
                  include: {
                    agencydetails: true,
                    earnestMoneyRegister: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!workOrderDetail) {
      return NextResponse.json(
        { error: "Work order not found", message: "Work order not found" },
        { status: 404 }
      );
    }

    const worksDetail = workOrderDetail.Bidagency?.WorksDetail;
    if (!worksDetail) {
      return NextResponse.json(
        {
          error: "Linked work detail record not found for this work order",
          message: "Linked work detail record not found for this work order",
        },
        { status: 404 }
      );
    }

    if (worksDetail.paymentDetails.length > 0) {
      return NextResponse.json(
        {
          error:
            "Cannot cancel this work order because bill payment records already exist.",
          message:
            "Cannot cancel this work order because bill payment records already exist.",
        },
        { status: 400 }
      );
    }

    const finalReason =
      cancelReason === "Other" && customReason
        ? `Other: ${customReason}`
        : cancelReason;

    const aoc = workOrderDetail.awardofcontractdetails;
    const workOrderNo = aoc?.workodermenonumber
      ? `${aoc.workodermenonumber}/${gpcode}/${new Date(
          aoc.workordeermemodate
        ).getFullYear()}`
      : "";
    const agencyName = workOrderDetail.Bidagency?.agencydetails?.name || "";

    const metaParts: string[] = [];
    if (workOrderNo) metaParts.push(`Work Order No: ${workOrderNo}`);
    if (agencyName) metaParts.push(`Agency: ${agencyName}`);
    if (resolutionNo) metaParts.push(`Resolution No: ${resolutionNo}`);
    if (formattedResolutionDate) {
      metaParts.push(`Resolution Date: ${formattedResolutionDate}`);
    }
    if (releaseForRetender) {
      metaParts.push("Released to Action Plan for Re-tender");
    }
    if (remarks) metaParts.push(`Remarks: ${remarks}`);

    const combinedRemarks = metaParts.join(" | ");

    const emdCandidates = worksDetail.biddingAgencies.flatMap((ba) =>
      ba.earnestMoneyRegister.map((entry) => ({
        entry,
        agencyName:
          entry.bidderAgencyName || ba.agencydetails?.name || "Unknown Agency",
        effectiveStatus: getEffectiveRegisterStatus(entry),
      }))
    );

    const emdToMarkRefundDue = emdCandidates.filter(
      (item) =>
        item.effectiveStatus !== "REFUNDED" &&
        item.effectiveStatus !== "FORFEITED" &&
        item.effectiveStatus !== "ADJUSTED"
    );

    const cancellation = await db.$transaction(async (tx) => {
      // WorkOrderCancellation.workOrderId relates to WorksDetail.id in Prisma schema
      const record = await tx.workOrderCancellation.create({
        data: {
          workOrderId: worksDetail.id,
          cancelReason: finalReason,
          cancelDate: parsedCancelDate,
          cancelledBy: cancelledById,
          remarks: combinedRemarks || null,
          documents: documents || null,
          status: "APPROVED",
        },
      });

      await tx.worksDetail.update({
        where: { id: worksDetail.id },
        data: {
          workStatus: "approved",
          tenderStatus: "Cancelled",
          awardofContractId: null,
        },
      });

      if (releaseForRetender) {
        await tx.approvedActionPlanDetails.update({
          where: { id: worksDetail.approvedActionPlanDetailsId },
          data: { isPublish: false },
        });
      }

      // Mark un-refunded EMD entries as REFUND_DUE
      for (const item of emdToMarkRefundDue) {
        const cancelNote = `Work order cancelled (${finalReason}) - EMD refund due`;
        const updatedRemarks = item.entry.remarks?.includes("EMD refund due")
          ? item.entry.remarks
          : item.entry.remarks
          ? `${item.entry.remarks} | ${cancelNote}`
          : cancelNote;

        await tx.earnestMoneyRegister.update({
          where: { id: item.entry.id },
          data: {
            registerStatus: "REFUND_DUE",
            paymentstatus: mapRegisterStatusToLegacyStatus("REFUND_DUE"),
            remarks: updatedRemarks,
          },
        });
      }

      await tx.workorderdetails.delete({
        where: { id: workOrderId },
      });

      if (workOrderDetail.awardofContractId) {
        const [remainingOrders, remainingWorks] = await Promise.all([
          tx.workorderdetails.count({
            where: { awardofContractId: workOrderDetail.awardofContractId },
          }),
          tx.worksDetail.count({
            where: { awardofContractId: workOrderDetail.awardofContractId },
          }),
        ]);

        if (remainingOrders === 0 && remainingWorks === 0) {
          await tx.awardofContract.delete({
            where: { id: workOrderDetail.awardofContractId },
          });
        }
      }

      return record;
    });

    const emdRefundEntries = emdCandidates.map((item) => {
      const wasMarkedDue = emdToMarkRefundDue.some(
        (d) => d.entry.id === item.entry.id
      );
      const finalStatus = wasMarkedDue ? "REFUND_DUE" : item.effectiveStatus;
      const amount =
        item.entry.amountReceived ?? item.entry.earnestMoneyAmount ?? 0;
      return {
        id: item.entry.id,
        agencyName: item.agencyName,
        amount,
        status: finalStatus,
        isRefundDue: finalStatus === "REFUND_DUE",
      };
    });

    const hasRegisterEntries = emdRefundEntries.length > 0;
    const totalToRefund = hasRegisterEntries
      ? emdRefundEntries
          .filter((e) => e.isRefundDue)
          .reduce((sum, e) => sum + e.amount, 0)
      : worksDetail.earnestMoneyFee;

    const emdRefund = {
      workOrderNo: workOrderNo || null,
      agencyName: agencyName || null,
      workEmdFee: worksDetail.earnestMoneyFee,
      totalToRefund,
      hasRegisterEntries,
      entries: emdRefundEntries,
    };

    revalidatePath("/admindashboard/manage-tender/cancel-work-order");
    revalidatePath("/admindashboard/manage-tender/workorder-status");
    revalidatePath("/admindashboard/manage-tender/workorderdetails");
    revalidatePath("/admindashboard/manage-tender/tender-status-report");
    revalidatePath("/admindashboard/manage-tender/cancel-tender");
    revalidatePath("/admindashboard/register/earnest-money");

    return NextResponse.json({
      success: true,
      message: "Work order cancelled successfully",
      data: cancellation,
      emdRefund,
    });
  } catch (error) {
    console.error("Work order cancellation error:", error);
    return NextResponse.json(
      {
        error: "Failed to cancel work order",
        message: "Failed to cancel work order",
      },
      { status: 500 }
    );
  }
}
