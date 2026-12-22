import { db } from "@/lib/db";
import { getEffectiveRegisterStatus } from "@/lib/earnest-money-utils";
import { CancelWorkOrderClient } from "./client";

export const dynamic = "force-dynamic";

const OBJECT_ID_REGEX = /^[a-fA-F0-9]{24}$/;

async function getCancelWorkOrderData() {
  const [workOrders, cancellations] = await Promise.all([
    db.workorderdetails.findMany({
      where: {
        Bidagency: {
          WorksDetail: {
            workStatus: {
              in: ["workorder", "yettostart", "workinprogress"],
            },
            tenderStatus: {
              in: ["AOC"],
            },
          },
        },
      },
      include: {
        awardofcontractdetails: true,
        Bidagency: {
          include: {
            agencydetails: true,
            earnestMoneyRegister: true,
            WorksDetail: {
              include: {
                nitDetails: true,
                ApprovedActionPlanDetails: true,
                paymentDetails: {
                  select: { id: true },
                },
              },
            },
          },
        },
      },
      orderBy: {
        awardofcontractdetails: {
          workordeermemodate: "desc",
        },
      },
    }),
    db.workOrderCancellation.findMany({
      orderBy: {
        cancelDate: "desc",
      },
    }),
  ]);

  // Fetch linked WorksDetail separately so any legacy orphan records do not crash the page
  const worksDetailIds = Array.from(
    new Set(
      cancellations
        .map((c) => c.workOrderId)
        .filter((id): id is string => OBJECT_ID_REGEX.test(id))
    )
  );

  const userIds = Array.from(
    new Set(
      cancellations
        .map((c) => c.cancelledBy)
        .filter((id): id is string => OBJECT_ID_REGEX.test(id))
    )
  );

  const [worksDetails, users] = await Promise.all([
    worksDetailIds.length > 0
      ? db.worksDetail.findMany({
          where: { id: { in: worksDetailIds } },
          include: {
            nitDetails: true,
            ApprovedActionPlanDetails: true,
            biddingAgencies: {
              include: {
                agencydetails: true,
                earnestMoneyRegister: true,
              },
            },
          },
        })
      : [],
    userIds.length > 0
      ? db.user.findMany({
          where: { id: { in: userIds } },
          select: { id: true, name: true, email: true },
        })
      : [],
  ]);

  const worksDetailMap = new Map(worksDetails.map((w) => [w.id, w]));
  const userMap = new Map(
    users.map((u) => [u.id, u.name || u.email || u.id])
  );

  const serializedWorkOrders = workOrders.map((wo) => {
    const wd = wo.Bidagency?.WorksDetail;
    const aoc = wo.awardofcontractdetails;
    const bidderEmd = wo.Bidagency?.earnestMoneyRegister?.[0];
    const emdAmount =
      bidderEmd?.amountReceived ??
      bidderEmd?.earnestMoneyAmount ??
      wd?.earnestMoneyFee ??
      0;

    return {
      id: wo.id,
      workOrderMemoNumber: aoc?.workodermenonumber ?? null,
      workOrderMemoDate: aoc?.workordeermemodate
        ? aoc.workordeermemodate.toISOString()
        : null,
      isDelivered: aoc?.isdelivery ?? false,
      agencyName: wo.Bidagency?.agencydetails?.name ?? "N/A",
      biddingAmount:
        wo.Bidagency?.biddingAmount ?? wd?.finalEstimateAmount ?? null,
      emdAmount,
      workStatus: wd?.workStatus ?? "unknown",
      tenderStatus: wd?.tenderStatus ?? "unknown",
      workslno: wd?.workslno ?? null,
      nitMemoNumber: wd?.nitDetails?.memoNumber ?? null,
      nitMemoDate: wd?.nitDetails?.memoDate
        ? wd.nitDetails.memoDate.toISOString()
        : null,
      activityDescription:
        wd?.ApprovedActionPlanDetails?.activityDescription ?? "",
      activityCode: wd?.ApprovedActionPlanDetails?.activityCode ?? "",
      schemeName: wd?.ApprovedActionPlanDetails?.schemeName ?? "",
      paymentCount: wd?.paymentDetails?.length ?? 0,
    };
  });

  const serializedCancellations = cancellations.map((c) => {
    const wd = worksDetailMap.get(c.workOrderId);
    const emdEntries = (wd?.biddingAgencies ?? []).flatMap((ba) =>
      ba.earnestMoneyRegister.map((entry) => {
        const effectiveStatus = getEffectiveRegisterStatus(entry);
        const amount = entry.amountReceived ?? entry.earnestMoneyAmount ?? 0;
        const isRefundDue =
          effectiveStatus === "REFUND_DUE" ||
          effectiveStatus === "HELD" ||
          effectiveStatus === "RECEIVED";

        return {
          id: entry.id,
          agencyName:
            entry.bidderAgencyName || ba.agencydetails?.name || "Unknown Agency",
          amount,
          status: effectiveStatus,
          isRefundDue,
        };
      })
    );

    const hasRegisterEntries = emdEntries.length > 0;
    const workEmdFee = wd?.earnestMoneyFee ?? 0;
    const totalToRefund = hasRegisterEntries
      ? emdEntries
          .filter((e) => e.isRefundDue)
          .reduce((sum, e) => sum + e.amount, 0)
      : workEmdFee;

    return {
      id: c.id,
      workOrderId: c.workOrderId,
      cancelReason: c.cancelReason,
      cancelDate: c.cancelDate.toISOString(),
      cancelledByName: userMap.get(c.cancelledBy) ?? c.cancelledBy,
      remarks: c.remarks ?? null,
      documents: c.documents ?? null,
      status: c.status,
      nitMemoNumber: wd?.nitDetails?.memoNumber ?? null,
      nitMemoDate: wd?.nitDetails?.memoDate
        ? wd.nitDetails.memoDate.toISOString()
        : null,
      workslno: wd?.workslno ?? null,
      activityDescription:
        wd?.ApprovedActionPlanDetails?.activityDescription ?? "",
      schemeName: wd?.ApprovedActionPlanDetails?.schemeName ?? "",
      emdRefund: {
        workEmdFee,
        totalToRefund,
        hasRegisterEntries,
        entries: emdEntries,
      },
    };
  });

  return {
    workOrders: serializedWorkOrders,
    cancellations: serializedCancellations,
  };
}

export default async function CancelWorkOrderPage() {
  const { workOrders, cancellations } = await getCancelWorkOrderData();

  return (
    <CancelWorkOrderClient
      initialWorkOrders={workOrders}
      initialCancellations={cancellations}
    />
  );
}
