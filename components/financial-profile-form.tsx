"use client";

import { FormEvent, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Input } from "@/components/ui/input";

type IncomeSource = "freelance_business" | "interest" | "pension" | "rental_taxable" | "other_taxable" | "capital_gains" | "gift_or_transfer";
type IncomeFrequency = "monthly" | "annual";
type MoneyValue = string;

type OtherIncome = { id: string; source: IncomeSource; amount: string; frequency: IncomeFrequency };

export type AnalysisPayload = {
  transactions: Array<{ occurred_at: string; description: string; amount: MoneyValue; direction: "CR" | "DR"; channel: string }>;
  available_balance: MoneyValue;
  monthly_savings_goal: MoneyValue;
  monthly_income_growth_goal: MoneyValue;
  tax_profile: {
    financial_year: "TY_2026_27";
    tax_regime: "auto";
    gross_annual_income: MoneyValue;
    salary_income: MoneyValue;
    other_income_sources: Array<{ source: IncomeSource; amount: MoneyValue; frequency: IncomeFrequency }>;
  };
};

const expenseFields = [
  { key: "rent", label: "Housing / rent", description: "MANUAL-RENT-PAYMENT" },
  { key: "groceries", label: "Groceries", description: "MANUAL-BLINKIT-GROCERIES" },
  { key: "dining", label: "Food & dining", description: "MANUAL-ZOMATO-FOOD" },
  { key: "utilities", label: "Utilities", description: "MANUAL-ELECTRICITY-UTILITY" },
  { key: "transport", label: "Transport", description: "MANUAL-UBER-TRANSPORT" },
  { key: "investments", label: "SIP / investments", description: "MANUAL-SIP-MUTUAL-FUND" },
  { key: "insurance", label: "Insurance premium", description: "MANUAL-INSURANCE-PREMIUM" },
  { key: "other", label: "Other recurring spends", description: "MANUAL-OTHER-EXPENSE" },
] as const;

const incomeSources: Record<IncomeSource, { label: string; description: string; help: string }> = {
  freelance_business: { label: "Freelance / business income", description: "MANUAL-FREELANCE-INCOME", help: "Included as ordinary taxable income." },
  interest: { label: "Bank / FD interest", description: "MANUAL-INTEREST-INCOME", help: "Included as ordinary taxable income." },
  pension: { label: "Pension", description: "MANUAL-PENSION-INCOME", help: "Included as ordinary taxable income." },
  rental_taxable: { label: "Rental income", description: "MANUAL-RENTAL-INCOME", help: "Enter the taxable amount after property-specific calculations." },
  other_taxable: { label: "Other taxable income", description: "MANUAL-OTHER-INCOME", help: "Included as ordinary taxable income." },
  capital_gains: { label: "Capital gains", description: "MANUAL-CAPITAL-GAINS", help: "Flagged for review; asset-specific tax rules apply." },
  gift_or_transfer: { label: "Gift / family transfer", description: "MANUAL-GIFT-TRANSFER", help: "Flagged for review; taxability depends on the relationship and source." },
};

type ExpenseKey = (typeof expenseFields)[number]["key"];
type FormValues = Record<ExpenseKey, string> & {
  availableBalance: string;
  monthlySalary: string;
  monthlyGrossSalary: string;
  monthlySavingsGoal: string;
  monthlyIncomeGrowthGoal: string;
};

const initialValues: FormValues = {
  availableBalance: "",
  monthlySalary: "",
  monthlyGrossSalary: "",
  monthlySavingsGoal: "25000",
  monthlyIncomeGrowthGoal: "0",
  rent: "0",
  groceries: "0",
  dining: "0",
  utilities: "0",
  transport: "0",
  investments: "0",
  insurance: "0",
  other: "0",
};

const MONEY_PATTERN = /^\d+(?:\.\d{1,2})?$/;

function moneyValue(value: string, label: string, positive = false): MoneyValue {
  const input = value.trim();
  if (!input) return "0";
  if (!MONEY_PATTERN.test(input)) throw new Error(`${label} must be a non-negative INR amount with no more than two decimal places.`);
  const [whole, fraction] = input.split(".");
  const normalized = `${whole.replace(/^0+(?=\d)/, "") || "0"}${fraction ? `.${fraction}` : ""}`;
  if (positive && !/[1-9]/.test(normalized)) throw new Error(`${label} must be greater than ₹0.`);
  return normalized;
}

function multiplyMoney(value: MoneyValue, factor: number): MoneyValue {
  const [whole, fraction = ""] = value.split(".");
  const minorUnits = BigInt(`${whole}${fraction.padEnd(2, "0")}`) * BigInt(factor);
  const digits = minorUnits.toString().padStart(3, "0");
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

function divideMoney(value: MoneyValue, divisor: number): MoneyValue {
  const [whole, fraction = ""] = value.split(".");
  const minorUnits = BigInt(`${whole}${fraction.padEnd(2, "0")}`);
  const divisorValue = BigInt(divisor);
  const rounded = (minorUnits + divisorValue / BigInt(2)) / divisorValue;
  const digits = rounded.toString().padStart(3, "0");
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
}

function hasValue(value: MoneyValue) {
  return /[1-9]/.test(value);
}

function MoneyInput({ id, label, value, onChange, required = false, hint }: { id: keyof FormValues; label: string; value: string; onChange: (value: string) => void; required?: boolean; hint?: string }) {
  const helpId = hint ? `${id}-hint` : undefined;
  return <label className="block text-sm" htmlFor={id}><span>{label}</span><Input aria-describedby={helpId} className="mt-1" id={id} inputMode="decimal" onChange={event => onChange(event.target.value)} pattern="[0-9]+([.][0-9]{1,2})?" required={required} type="text" value={value} />{hint && <span className="mt-1 block text-xs text-muted" id={helpId}>{hint}</span>}</label>;
}

export function FinancialProfileForm({ onRun, running }: { onRun: (payload: AnalysisPayload) => Promise<void>; running: boolean }) {
  const [values, setValues] = useState<FormValues>(initialValues);
  const [otherIncome, setOtherIncome] = useState<OtherIncome[]>([]);
  const [inputError, setInputError] = useState("");

  function update(key: keyof FormValues, value: string) {
    setValues(current => ({ ...current, [key]: value }));
  }

  function addIncome() {
    setOtherIncome(current => [...current, { id: `${Date.now()}-${Math.random().toString(36).slice(2)}`, source: "interest", amount: "", frequency: "monthly" }]);
  }

  function updateIncome<K extends keyof OtherIncome>(id: string, key: K, value: OtherIncome[K]) {
    setOtherIncome(current => current.map(income => income.id === id ? { ...income, [key]: value } : income));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setInputError("");
    try {
      const monthlySalary = moneyValue(values.monthlySalary, "Monthly salary received", true);
      const grossInput = moneyValue(values.monthlyGrossSalary, "Monthly gross salary");
      const monthlyGrossSalary = hasValue(grossInput) ? grossInput : monthlySalary;
      const taxIncomeSources = otherIncome.flatMap(income => {
        const value = moneyValue(income.amount, incomeSources[income.source].label);
        return hasValue(value) ? [{ source: income.source, amount: value, frequency: income.frequency }] : [];
      });
      const occurredAt = new Date().toISOString();
      const transactions: AnalysisPayload["transactions"] = [
        { occurred_at: occurredAt, description: "MANUAL-NEFT-SALARY", amount: monthlySalary, direction: "CR", channel: "MANUAL" },
        ...expenseFields.flatMap(({ key, label, description }) => {
          const value = moneyValue(values[key], label);
          return hasValue(value) ? [{ occurred_at: occurredAt, description, amount: value, direction: "DR" as const, channel: "MANUAL" }] : [];
        }),
        ...taxIncomeSources.map(income => ({
          occurred_at: occurredAt,
          description: incomeSources[income.source].description,
          amount: income.frequency === "monthly" ? income.amount : divideMoney(income.amount, 12),
          direction: "CR" as const,
          channel: "MANUAL",
        })),
      ];
      await onRun({
        transactions,
        available_balance: moneyValue(values.availableBalance, "Current available balance"),
        monthly_savings_goal: moneyValue(values.monthlySavingsGoal, "Monthly savings goal"),
        monthly_income_growth_goal: moneyValue(values.monthlyIncomeGrowthGoal, "Income growth target"),
        tax_profile: {
          financial_year: "TY_2026_27",
          tax_regime: "auto",
          gross_annual_income: multiplyMoney(monthlyGrossSalary, 12),
          salary_income: multiplyMoney(monthlyGrossSalary, 12),
          other_income_sources: taxIncomeSources,
        },
      });
    } catch (reason) {
      setInputError(reason instanceof Error ? reason.message : "Check your financial inputs and try again.");
    }
  }

  return <Card className="mb-5">
    <CardHeader><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Your financial inputs</p><p className="mt-1 text-sm text-muted">Enter your own monthly figures. Goals may exceed your current income—the planner will quantify the gap instead of rejecting the scenario.</p></CardHeader>
    <CardContent>
      <form className="space-y-6" onSubmit={submit}>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
          <MoneyInput id="availableBalance" label="Current available balance (₹)" onChange={value => update("availableBalance", value)} required value={values.availableBalance} />
          <MoneyInput id="monthlySalary" label="Monthly salary received (₹)" onChange={value => update("monthlySalary", value)} required value={values.monthlySalary} />
          <MoneyInput id="monthlyGrossSalary" label="Monthly gross salary (optional, ₹)" onChange={value => update("monthlyGrossSalary", value)} value={values.monthlyGrossSalary} />
          <MoneyInput id="monthlySavingsGoal" label="Monthly savings goal (₹)" onChange={value => update("monthlySavingsGoal", value)} value={values.monthlySavingsGoal} />
          <MoneyInput hint="Any non-negative INR amount; up to two decimal places." id="monthlyIncomeGrowthGoal" label="Income growth target (optional, ₹)" onChange={value => update("monthlyIncomeGrowthGoal", value)} value={values.monthlyIncomeGrowthGoal} />
        </div>
        <p className="-mt-3 text-xs text-muted">Use the gross amount from your payslip before TDS for a more accurate tax estimate. The income growth target is the extra reliable monthly take-home you want to create; leave it at ₹0 if you do not have one.</p>
        <fieldset><legend className="text-sm font-medium">Average monthly spending (₹)</legend><div className="mt-3 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {expenseFields.map(({ key, label }) => <MoneyInput id={key} key={key} label={label} onChange={value => update(key, value)} value={values[key]} />)}
        </div></fieldset>
        <fieldset><legend className="text-sm font-medium">Other money received <span className="font-normal text-muted">(optional)</span></legend><div className="mt-1 flex flex-wrap items-center justify-between gap-3"><p className="text-xs text-muted">Add the source and amount if it should be considered. Capital gains and gifts are flagged rather than guessed.</p><Button onClick={addIncome} type="button" variant="secondary">Add income source</Button></div>
          {otherIncome.length > 0 && <div className="mt-3 space-y-3">{otherIncome.map(income => <div className="grid items-end gap-3 rounded-md border border-line p-3 md:grid-cols-[minmax(0,1fr)_9rem_8rem_auto]" key={income.id}>
            <label className="block text-sm" htmlFor={`source-${income.id}`}><span>Where did it come from?</span><select className="mt-1 h-10 w-full rounded-md border border-line bg-transparent px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20" id={`source-${income.id}`} onChange={event => updateIncome(income.id, "source", event.target.value as IncomeSource)} value={income.source}>{Object.entries(incomeSources).map(([value, option]) => <option key={value} value={value}>{option.label}</option>)}</select><span className="mt-1 block text-xs text-muted">{incomeSources[income.source].help}</span></label>
            <label className="block text-sm" htmlFor={`amount-${income.id}`}><span>Amount (₹)</span><Input className="mt-1" id={`amount-${income.id}`} inputMode="decimal" onChange={event => updateIncome(income.id, "amount", event.target.value)} pattern="[0-9]+([.][0-9]{1,2})?" type="text" value={income.amount} /></label>
            <label className="block text-sm" htmlFor={`frequency-${income.id}`}><span>Frequency</span><select className="mt-1 h-10 w-full rounded-md border border-line bg-transparent px-3 text-sm outline-none focus:border-accent focus:ring-2 focus:ring-accent/20" id={`frequency-${income.id}`} onChange={event => updateIncome(income.id, "frequency", event.target.value as IncomeFrequency)} value={income.frequency}><option value="monthly">Monthly</option><option value="annual">Annual</option></select></label>
            <Button aria-label="Remove income source" onClick={() => setOtherIncome(current => current.filter(item => item.id !== income.id))} type="button" variant="ghost">Remove</Button>
          </div>)}</div>}
        </fieldset>
        {inputError && <p className="rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert">{inputError}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3"><p className="max-w-2xl text-xs leading-5 text-muted">Tax calculations use the official Tax Year 2026–27 slab structure. <a className="underline underline-offset-2" href="https://www.indiabudget.gov.in/doc/memo.pdf" rel="noreferrer" target="_blank">Read the Government of India reference</a>. Do not enter account numbers, card numbers, PINs, OTPs, or passwords.</p><Button disabled={running} type="submit">{running ? "Analyzing…" : "Run my analysis"}</Button></div>
      </form>
    </CardContent>
  </Card>;
}
