import {
  ArrowUpRight,
  Bell,
  CircleCheckBig,
  CreditCard,
  DollarSign,
  Landmark,
  Receipt,
  TriangleAlert,
  X,
} from "lucide-react";
import { getRouteApi, useRouter } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import {
  AddPaymentModal,
  type EditablePayment,
  type RecurringFrequency,
} from "./AddPaymentModal";
import {
  deletePaymentFn,
  markPaymentPaidFn,
} from "@/components/dashboard/dashboard.functions";
import { PaymentCalendarModal } from "./PaymentCalendarModal";
import { DashboardHeader } from "./DashboardHeader";
import { StatsGrid } from "./StatsGrid";
import { PaymentCard } from "./PaymentCard";
import { PaymentHistory } from "./PaymentHistory";
import { PaymentsSection } from "./PaymentsSection";
import { ScanBillButton } from "./ScanBillButton";
import type { ExtractedPayment } from "./smart-add.server";
import {
  countDueThisWeekMonday,
  describeDuePayments,
  formatCurrency,
  formatDate,
  getFirstName,
  getPaymentStatus,
  getTimeOfDayGreeting,
  getUpcomingStats,
  localDateKey,
} from "./dashboard-utils";
import type { StatCardProps } from "./StatCard";

type PaymentType = "credit_card" | "loan" | "recurring_bill";

const routeApi = getRouteApi("/dashboard");

export function Dashboard() {
  const data = routeApi.useLoaderData();
  const router = useRouter();
  const [isAddPaymentOpen, setIsAddPaymentOpen] = useState(false);
  const [addPaymentType, setAddPaymentType] = useState<PaymentType>("credit_card");
  const [paymentToEdit, setPaymentToEdit] = useState<EditablePayment | null>(
    null,
  );
  const [scanPrefill, setScanPrefill] = useState<ExtractedPayment | null>(null);
  const [scanNotice, setScanNotice] = useState<{
    isError: boolean;
    text: string;
  } | null>(null);
  const [isCalendarOpen, setIsCalendarOpen] = useState(false);
  const [isMounted, setIsMounted] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [markingPaidId, setMarkingPaidId] = useState<string | null>(null);
  const greeting = getTimeOfDayGreeting();
  const displayName = getFirstName(data.user?.name ?? data.user?.email);

  const upcomingPayments = [
    ...data.creditCards.map((card) => ({
      date: new Date(card.dueDate),
      amount: card.amountDue,
      autoPay: false,
      type: "credit_card" as const,
    })),
    ...data.loans.map((loan) => ({
      date: new Date(loan.nextPayment),
      amount: loan.monthlyPayment,
      autoPay: loan.autoPay,
      type: "loan" as const,
    })),
    ...data.recurringBills.map((bill) => ({
      date: new Date(bill.dueDate),
      amount: bill.amount,
      autoPay: bill.autoPay,
      type: "recurring_bill" as const,
    })),
  ];

  // Computed here rather than on the server so "today" is the user's day, the
  // same one the payment status badges use.
  const stats = getUpcomingStats(upcomingPayments);
  const dueThisWeekCount = countDueThisWeekMonday(upcomingPayments);

  const dueThisWeekText = describeDuePayments(stats.overdueCount, dueThisWeekCount);

  const statsItems: StatCardProps[] = [
    {
      label: "Total Upcoming",
      value: formatCurrency(stats.totalDue),
      icon: DollarSign,
      tone: "emerald",
    },
    {
      label: "Upcoming Payments",
      value: stats.upcomingPaymentsCount.toString(),
      icon: Bell,
      tone: "teal",
    },
    {
      label: "Auto-Pay Active",
      value: stats.autoPayCount.toString(),
      icon: ArrowUpRight,
      tone: "cyan",
    },
    {
      // How many is in the line under the greeting
      label: "Overdue",
      value: formatCurrency(stats.overdueTotal),
      icon: TriangleAlert,
      tone: stats.overdueCount > 0 ? "rose" : "slate",
    },
  ];

  const openAddPayment = (type: PaymentType, prefill: ExtractedPayment | null = null) => {
    setPaymentToEdit(null);
    setScanPrefill(prefill);
    setAddPaymentType(type);
    setIsAddPaymentOpen(true);
  };

  const smartAddProvider = data.smartAddProvider;
  const scanButton = smartAddProvider ? (
    <ScanBillButton
      onStart={() => setScanNotice(null)}
      onSaved={async (payment) => {
        await router.invalidate();
        const amount = payment.amount === undefined ? "" : ` ${formatCurrency(payment.amount)}`;
        const due = payment.dueDate ? ` due ${formatDate(payment.dueDate)}` : "";
        setScanNotice({
          isError: false,
          text: `Added "${payment.name}":${amount}${due}. Check it against your bill, and use Edit on its card to fix anything ${smartAddProvider} misread.`,
        });
      }}
      onNeedsDetails={(payment) => openAddPayment(payment.type ?? "credit_card", payment)}
      onError={(text) => setScanNotice({ isError: true, text })}
    />
  ) : null;

  useEffect(() => {
    const frame = requestAnimationFrame(() => setIsMounted(true));
    return () => cancelAnimationFrame(frame);
  }, []);

  const handleDelete = async (id: string, type: PaymentType) => {
    if (!confirm("Are you sure you want to delete this payment?")) return;

    setDeletingId(id);
    try {
      const res = await deletePaymentFn({ data: { id, type } });
      if (!res.success) alert(res.error ?? "Failed to delete payment");
      // Refreshed after a failure too, in case another tab changed it
      await router.invalidate();
    } catch (_error) {
      alert("Couldn't delete the payment. Please try again.");
    } finally {
      setDeletingId(null);
    }
  };

  const handleMarkPaid = async (id: string, type: PaymentType, name: string) => {
    if (!confirm(`Mark "${name}" as paid? Its due date moves to the next period.`)) return;

    setMarkingPaidId(id);
    try {
      // The user's calendar day; the server only knows UTC.
      const paidOn = localDateKey();
      const res = await markPaymentPaidFn({ data: { id, type, paidOn } });
      // e.g. "already marked as paid" from another tab, which the refresh shows
      if (!res.success) alert(res.error ?? "Failed to mark as paid");
      await router.invalidate();
    } catch (_error) {
      alert("Couldn't mark the payment as paid. Please try again.");
    } finally {
      setMarkingPaidId(null);
    }
  };

  return (
    <main className="min-h-screen bg-linear-to-br from-emerald-50 via-white to-cyan-50 pb-20">
      <AddPaymentModal
        isOpen={isAddPaymentOpen}
        onClose={() => {
          setIsAddPaymentOpen(false);
          setPaymentToEdit(null);
          setScanPrefill(null);
        }}
        paymentToEdit={paymentToEdit}
        defaultType={addPaymentType}
        prefill={scanPrefill}
        smartAddProvider={smartAddProvider}
      />
      <PaymentCalendarModal
        isOpen={isCalendarOpen}
        onClose={() => setIsCalendarOpen(false)}
        payments={upcomingPayments}
      />

      <div
        className={`mx-auto flex w-full max-w-7xl flex-col gap-12 px-4 py-12 transition-all duration-300 sm:px-6 lg:px-8 ${
          isMounted ? "translate-y-0 opacity-100" : "translate-y-2 opacity-0"
        }`}
      >
        <DashboardHeader
          greeting={greeting}
          displayName={displayName}
          dueText={dueThisWeekText}
          onOpenCalendar={() => setIsCalendarOpen(true)}
          onAddPayment={() => openAddPayment("credit_card")}
          scanButton={scanButton}
        />

        {scanNotice ? (
          <div
            role={scanNotice.isError ? "alert" : "status"}
            className={`flex items-start justify-between gap-4 rounded-2xl border px-5 py-4 text-sm font-medium shadow-sm ${
              scanNotice.isError
                ? "border-rose-200 bg-rose-50 text-rose-700"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
          >
            <p className="flex items-start gap-3">
              {scanNotice.isError ? (
                <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
              ) : (
                <CircleCheckBig className="mt-0.5 h-4 w-4 shrink-0" />
              )}
              {scanNotice.text}
            </p>
            <button
              type="button"
              onClick={() => setScanNotice(null)}
              aria-label="Dismiss"
              className="rounded-lg p-1 opacity-70 transition-opacity hover:opacity-100"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        ) : null}

        <StatsGrid stats={statsItems} />

        <PaymentsSection
          title="Credit Cards"
          count={data.creditCards.length}
          icon={CreditCard}
          iconClassName="bg-emerald-100 text-emerald-600"
          addLabel="Add a credit card"
          onAdd={() => openAddPayment("credit_card")}
        >
          {data.creditCards.map((card) => (
            <PaymentCard
              key={card.id}
              name={card.name}
              provider={card.provider}
              amount={formatCurrency(card.amountDue)}
              date={formatDate(card.dueDate)}
              status={getPaymentStatus(card.dueDate, false)}
              icon={CreditCard}
              detail={
                card.minimumPayment > 0
                  ? `Minimum ${formatCurrency(card.minimumPayment)}`
                  : undefined
              }
              onEdit={() => {
                setPaymentToEdit({
                  id: card.id,
                  type: "credit_card",
                  name: card.name,
                  provider: card.provider,
                  amount: card.amountDue,
                  date: new Date(card.dueDate).toISOString(),
                  minimumPayment: card.minimumPayment,
                  status: card.status,
                });
                setIsAddPaymentOpen(true);
              }}
              onDelete={() => void handleDelete(card.id, "credit_card")}
              isDeleting={deletingId === card.id}
              onMarkPaid={() => void handleMarkPaid(card.id, "credit_card", card.name)}
              isMarkingPaid={markingPaidId === card.id}
            />
          ))}
        </PaymentsSection>

        <PaymentsSection
          title="Loans"
          count={data.loans.length}
          icon={Landmark}
          iconClassName="bg-blue-100 text-blue-600"
          addLabel="Add a loan"
          onAdd={() => openAddPayment("loan")}
        >
          {data.loans.map((loan) => (
            <PaymentCard
              key={loan.id}
              name={loan.name}
              provider={loan.provider}
              amount={formatCurrency(loan.monthlyPayment)}
              date={formatDate(loan.nextPayment)}
              status={getPaymentStatus(loan.nextPayment, loan.autoPay)}
              icon={Landmark}
              detail={
                // 0 means no balance was entered (or it is paid off)
                loan.remainingBalance > 0
                  ? `${formatCurrency(loan.remainingBalance)} remaining`
                  : undefined
              }
              onEdit={() => {
                setPaymentToEdit({
                  id: loan.id,
                  type: "loan",
                  name: loan.name,
                  provider: loan.provider,
                  amount: loan.monthlyPayment,
                  date: new Date(loan.nextPayment).toISOString(),
                  remainingBalance: loan.remainingBalance,
                  autoPay: loan.autoPay,
                });
                setIsAddPaymentOpen(true);
              }}
              onDelete={() => void handleDelete(loan.id, "loan")}
              isDeleting={deletingId === loan.id}
              onMarkPaid={() => void handleMarkPaid(loan.id, "loan", loan.name)}
              isMarkingPaid={markingPaidId === loan.id}
            />
          ))}
        </PaymentsSection>

        <PaymentsSection
          title="Recurring Bills"
          count={data.recurringBills.length}
          icon={Receipt}
          iconClassName="bg-purple-100 text-purple-600"
          addLabel="Add a recurring bill"
          onAdd={() => openAddPayment("recurring_bill")}
        >
          {data.recurringBills.map((bill) => (
            <PaymentCard
              key={bill.id}
              name={bill.name}
              provider={bill.provider}
              amount={formatCurrency(bill.amount)}
              date={formatDate(bill.dueDate)}
              status={getPaymentStatus(bill.dueDate, bill.autoPay)}
              icon={Receipt}
              frequency={bill.frequency}
              onEdit={() => {
                setPaymentToEdit({
                  id: bill.id,
                  type: "recurring_bill",
                  name: bill.name,
                  provider: bill.provider,
                  amount: bill.amount,
                  date: new Date(bill.dueDate).toISOString(),
                  category: bill.category,
                  autoPay: bill.autoPay,
                  frequency: bill.frequency as RecurringFrequency,
                });
                setIsAddPaymentOpen(true);
              }}
              onDelete={() => void handleDelete(bill.id, "recurring_bill")}
              isDeleting={deletingId === bill.id}
              onMarkPaid={() => void handleMarkPaid(bill.id, "recurring_bill", bill.name)}
              isMarkingPaid={markingPaidId === bill.id}
            />
          ))}
        </PaymentsSection>

        {data.paymentHistory.length > 0 && (
          <PaymentHistory payments={data.paymentHistory} />
        )}
      </div>
    </main>
  );
}
