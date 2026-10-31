import { useEffect, useId, useRef, useState } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  CreditCard,
  Landmark,
  Receipt,
  X,
  Check,
  Calendar,
  DollarSign,
  Building2,
} from "lucide-react";
import { addPaymentFn, updatePaymentFn } from "./dashboard.functions";
import { toDateKey } from "./dashboard-utils";
import { SmartAddPanel, type SmartAddProvider } from "./SmartAddPanel";
import type { ExtractedPayment } from "./smart-add.server";

type PaymentType = "credit_card" | "loan" | "recurring_bill";
export type RecurringFrequency = "monthly" | "biweekly";

export interface EditablePayment {
  id: string;
  type: PaymentType;
  name: string;
  provider: string;
  amount: number;
  date: string;
  minimumPayment?: number;
  remainingBalance?: number;
  category?: string;
  autoPay?: boolean;
  status?: string;
  frequency?: RecurringFrequency;
}

interface AddPaymentModalProps {
  isOpen: boolean;
  onClose: () => void;
  paymentToEdit?: EditablePayment | null;
  /** The type selected when adding a new payment */
  defaultType?: PaymentType;
  /** What Scan a Bill read from a bill it couldn't save on its own */
  prefill?: ExtractedPayment | null;
  smartAddProvider?: SmartAddProvider | null;
}

export function AddPaymentModal({
  isOpen,
  onClose,
  paymentToEdit = null,
  defaultType = "credit_card",
  prefill = null,
  smartAddProvider = null,
}: AddPaymentModalProps) {
  const router = useRouter();
  const id = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const [type, setType] = useState<PaymentType>("credit_card");
  const [frequency, setFrequency] = useState<RecurringFrequency>("monthly");
  const [isLoading, setIsLoading] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  // Generic form state - in a real app use React Hook Form or TanStack Form
  const [name, setName] = useState("");
  const [provider, setProvider] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState("");

  // Specifics
  const [minimumPayment, setMinimumPayment] = useState("");
  const [remainingBalance, setRemainingBalance] = useState("");
  const [category, setCategory] = useState("");
  const [autoPay, setAutoPay] = useState(false);

  const isEditing = paymentToEdit !== null;

  // Only fields Claude found are filled in; the rest keep what was typed.
  const fillFromBill = (payment: ExtractedPayment) => {
    if (payment.type) setType(payment.type);
    if (payment.name) setName(payment.name);
    if (payment.provider) setProvider(payment.provider);
    if (payment.amount !== undefined) setAmount(payment.amount.toString());
    if (payment.dueDate) setDate(payment.dueDate);
    if (payment.minimumPayment !== undefined) setMinimumPayment(payment.minimumPayment.toString());
    if (payment.remainingBalance !== undefined) setRemainingBalance(payment.remainingBalance.toString());
    if (payment.category) setCategory(payment.category);
    if (payment.frequency) setFrequency(payment.frequency);
    if (payment.autoPay !== undefined) setAutoPay(payment.autoPay);
  };

  useEffect(() => {
    if (!isOpen) return;

    setSubmitError(null);

    if (paymentToEdit) {
      setType(paymentToEdit.type);
      setName(paymentToEdit.name);
      setProvider(paymentToEdit.provider);
      setAmount(paymentToEdit.amount.toString());
      // Extract YYYY-MM-DD from ISO string to correctly pre-fill the date input
      setDate(toDateKey(paymentToEdit.date));
      setMinimumPayment(
        paymentToEdit.minimumPayment?.toString() || "",
      );
      setRemainingBalance(paymentToEdit.remainingBalance?.toString() || "");
      setCategory(paymentToEdit.category || "");
      setAutoPay(paymentToEdit.autoPay ?? false);
      setFrequency(paymentToEdit.frequency || "monthly");
      return;
    }

    setType(defaultType);
    setName("");
    setProvider("");
    setAmount("");
    setDate("");
    setMinimumPayment("");
    setRemainingBalance("");
    setCategory("");
    setAutoPay(false);
    setFrequency("monthly");
    if (prefill) fillFromBill(prefill);
    // fillFromBill only calls state setters
  }, [isOpen, paymentToEdit, defaultType, prefill]);

  // Move focus into the dialog so keyboard and screen reader users land in it
  useEffect(() => {
    if (isOpen) dialogRef.current?.focus();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsLoading(true);
    setSubmitError(null);
    const fallbackError = isEditing
      ? "Failed to update payment"
      : "Failed to add payment";

    try {
      const baseData = {
        type,
        name,
        provider,
        amount: parseFloat(amount),
        // Sent as YYYY-MM-DD; the server stores it as UTC midnight
        date,
        minimumPayment: minimumPayment ? parseFloat(minimumPayment) : undefined,
        remainingBalance: remainingBalance ? parseFloat(remainingBalance) : undefined,
        status: paymentToEdit?.status || "Due Soon",
        category: category || undefined,
        autoPay,
        frequency: type === "recurring_bill" ? frequency : undefined,
      };

      const res = paymentToEdit
        ? await updatePaymentFn({
            data: {
              id: paymentToEdit.id,
              ...baseData,
            },
          })
        : await addPaymentFn({
            data: baseData,
          });

      if (!res.success) {
        setSubmitError(res.error || fallbackError);
        return;
      }

      // Reset form before closing so state is clean if modal re-opens immediately
      setName("");
      setProvider("");
      setAmount("");
      setDate("");
      setMinimumPayment("");
      setRemainingBalance("");
      setCategory("");
      setAutoPay(false);
      setFrequency("monthly");

      // Refresh data and close
      await router.invalidate();
      onClose();
    } catch (error: unknown) {
      console.error(error);
      setSubmitError(`${fallbackError}. Please check the details and try again.`);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      {/* Backdrop */}
      <div
        className="absolute inset-0 bg-gray-900/50 backdrop-blur-sm transition-opacity"
        onClick={onClose}
      />

      {/* Modal - Styled like the dashboard cards */}
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${id}-title`}
        tabIndex={-1}
        className="relative z-10 max-h-[calc(100vh-2rem)] w-full max-w-lg transform overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl shadow-emerald-900/20 transition-all outline-none sm:p-8"
      >
        {/* Header */}
        <div className="mb-8 flex items-center justify-between">
          <div>
            <h2 id={`${id}-title`} className="text-2xl font-black text-gray-900">
              {isEditing ? "Edit Payment" : "Add Payment"}
            </h2>
            <p className="mt-1 text-sm text-gray-500">
              {isEditing
                ? "Update your payment details."
                : "Track a new financial obligation."}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="rounded-xl bg-gray-100 p-2 text-gray-500 transition-colors hover:bg-gray-200 hover:text-gray-700"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-6">
          {prefill && !isEditing ? (
            <div
              role="status"
              className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
            >
              {smartAddProvider ?? "AI"} read this from your bill but couldn't find everything a
              payment needs. Fill in the rest, check it against your bill, and save.
            </div>
          ) : null}

          {isEditing ? null : (
            <SmartAddPanel provider={smartAddProvider} onFill={fillFromBill} />
          )}

          {/* Type Selector */}
          <div role="group" aria-label="Payment type" className="grid grid-cols-3 gap-3">
            <button
              type="button"
              onClick={() => setType("credit_card")}
              disabled={isEditing}
              aria-pressed={type === "credit_card"}
              className={`flex flex-col items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold transition-all ${
                type === "credit_card"
                  ? "border-emerald-500 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-500 ring-offset-2"
                  : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50"
              } ${isEditing ? "cursor-not-allowed opacity-60" : ""}`}
            >
              <CreditCard className="h-6 w-6" />
              Card
            </button>
            <button
              type="button"
              onClick={() => setType("loan")}
              disabled={isEditing}
              aria-pressed={type === "loan"}
              className={`flex flex-col items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold transition-all ${
                type === "loan"
                  ? "border-emerald-500 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-500 ring-offset-2"
                  : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50"
              } ${isEditing ? "cursor-not-allowed opacity-60" : ""}`}
            >
              <Landmark className="h-6 w-6" />
              Loan
            </button>
            <button
              type="button"
              onClick={() => setType("recurring_bill")}
              disabled={isEditing}
              aria-pressed={type === "recurring_bill"}
              className={`flex flex-col items-center justify-center gap-2 rounded-xl border p-3 text-sm font-semibold transition-all ${
                type === "recurring_bill"
                  ? "border-emerald-500 bg-emerald-50 text-emerald-700 ring-2 ring-emerald-500 ring-offset-2"
                  : "border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50"
              } ${isEditing ? "cursor-not-allowed opacity-60" : ""}`}
            >
              <Receipt className="h-6 w-6" />
              Bill
            </button>
          </div>

          {/* Common Fields */}
          <div className="space-y-4">
            <div>
              <label htmlFor={`${id}-name`} className="block text-sm font-semibold text-gray-700">
                Name
              </label>
              <input
                id={`${id}-name`}
                required
                type="text"
                maxLength={100}
                placeholder={
                  type === "credit_card"
                    ? "e.g. Chase Sapphire"
                    : type === "loan"
                      ? "e.g. Auto Loan"
                      : "e.g. Netflix"
                }
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="mt-1 block w-full rounded-xl border-gray-200 bg-gray-50 px-4 py-2.5 text-gray-900 transition-colors focus:border-emerald-500 focus:bg-white focus:ring-emerald-500"
              />
            </div>

            <div>
              <label htmlFor={`${id}-provider`} className="block text-sm font-semibold text-gray-700">
                Provider / Last 4 Digits
              </label>
              <div className="relative mt-1">
                <Building2 className="absolute top-2.5 left-3 h-5 w-5 text-gray-400" />
                <input
                  id={`${id}-provider`}
                  required
                  type="text"
                  maxLength={100}
                  placeholder={
                    type === "credit_card" ? "••••4589" : "e.g. Honda Finance"
                  }
                  value={provider}
                  onChange={(e) => setProvider(e.target.value)}
                  className="block w-full rounded-xl border-gray-200 bg-gray-50 pl-10 pr-4 py-2.5 text-gray-900 transition-colors focus:border-emerald-500 focus:bg-white focus:ring-emerald-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label htmlFor={`${id}-amount`} className="block text-sm font-semibold text-gray-700">
                  {type === "loan" ? "Monthly Payment" : "Amount Due"}
                </label>
                <div className="relative mt-1">
                  <DollarSign className="absolute top-2.5 left-3 h-5 w-5 text-gray-400" />
                  <input
                    id={`${id}-amount`}
                    required
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="block w-full rounded-xl border-gray-200 bg-gray-50 pl-10 pr-4 py-2.5 text-gray-900 transition-colors focus:border-emerald-500 focus:bg-white focus:ring-emerald-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor={`${id}-date`} className="block text-sm font-semibold text-gray-700">
                  {type === "loan" ? "Next Payment" : "Due Date"}
                </label>
                <div className="relative mt-1">
                  <Calendar className="absolute top-2.5 left-3 h-5 w-5 text-gray-400" />
                  <input
                    id={`${id}-date`}
                    required
                    type="date"
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="block w-full rounded-xl border-gray-200 bg-gray-50 pl-10 pr-4 py-2.5 text-gray-900 transition-colors focus:border-emerald-500 focus:bg-white focus:ring-emerald-500"
                  />
                </div>
              </div>
            </div>

            {/* Conditional Fields */}
            {type === "credit_card" && (
              <div>
                <label htmlFor={`${id}-minimum`} className="block text-sm font-semibold text-gray-700">
                  Minimum Payment
                </label>
                <div className="relative mt-1">
                  <DollarSign className="absolute top-2.5 left-3 h-5 w-5 text-gray-400" />
                  <input
                    id={`${id}-minimum`}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={minimumPayment}
                    onChange={(e) => setMinimumPayment(e.target.value)}
                    className="block w-full rounded-xl border-gray-200 bg-gray-50 pl-10 pr-4 py-2.5 text-gray-900 transition-colors focus:border-emerald-500 focus:bg-white focus:ring-emerald-500"
                  />
                </div>
              </div>
            )}

            {type === "loan" && (
              <div>
                <label htmlFor={`${id}-balance`} className="block text-sm font-semibold text-gray-700">
                  Remaining Balance
                </label>
                <div className="relative mt-1">
                  <DollarSign className="absolute top-2.5 left-3 h-5 w-5 text-gray-400" />
                  <input
                    id={`${id}-balance`}
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0.00"
                    value={remainingBalance}
                    onChange={(e) => setRemainingBalance(e.target.value)}
                    className="block w-full rounded-xl border-gray-200 bg-gray-50 pl-10 pr-4 py-2.5 text-gray-900 transition-colors focus:border-emerald-500 focus:bg-white focus:ring-emerald-500"
                  />
                </div>
              </div>
            )}

            {type === "recurring_bill" && (
              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label htmlFor={`${id}-category`} className="block text-sm font-semibold text-gray-700">
                    Category
                  </label>
                  <input
                    id={`${id}-category`}
                    type="text"
                    maxLength={100}
                    placeholder="e.g. Utilities"
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="mt-1 block w-full rounded-xl border-gray-200 bg-gray-50 px-4 py-2.5 text-gray-900 transition-colors focus:border-emerald-500 focus:bg-white focus:ring-emerald-500"
                  />
                </div>

                <div>
                  <label htmlFor={`${id}-frequency`} className="block text-sm font-semibold text-gray-700">
                    Frequency
                  </label>
                  <select
                    id={`${id}-frequency`}
                    value={frequency}
                    onChange={(e) =>
                      setFrequency(e.target.value as RecurringFrequency)}
                    className="mt-1 block w-full rounded-xl border-gray-200 bg-gray-50 px-4 py-2.5 text-gray-900 transition-colors focus:border-emerald-500 focus:bg-white focus:ring-emerald-500"
                  >
                    <option value="monthly">Monthly</option>
                    <option value="biweekly">Biweekly</option>
                  </select>
                </div>
              </div>
            )}

            {(type === "loan" || type === "recurring_bill") && (
              <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
                <input
                  type="checkbox"
                  id={`${id}-autopay`}
                  checked={autoPay}
                  onChange={(e) => setAutoPay(e.target.checked)}
                  className="h-5 w-5 rounded border-gray-300 text-emerald-600 focus:ring-emerald-500"
                />
                <label
                  htmlFor={`${id}-autopay`}
                  className="text-sm font-medium text-gray-700"
                >
                  Auto-pay enabled
                </label>
              </div>
            )}
          </div>

          {submitError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {submitError}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={isLoading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-6 py-3.5 text-base font-bold text-white shadow-lg shadow-emerald-900/20 transition-all hover:translate-y-0.5 hover:bg-emerald-700 disabled:opacity-50"
          >
            {isLoading
              ? isEditing
                ? "Saving..."
                : "Adding..."
              : isEditing
                ? "Save Changes"
                : "Add Payment"}
            {!isLoading && <Check className="h-5 w-5" />}
          </button>
        </form>
      </div>
    </div>
  );
}
