"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { FinancialProfileForm, type AnalysisPayload } from "@/components/financial-profile-form";
import { FinancialInsights, type FinancialPlan } from "@/components/financial-insights";
import { Pipeline, type Agent, type AgentState } from "@/components/pipeline";
import { api, apiBase, csrf } from "@/lib/api";
import { inr } from "@/lib/utils";

type User = { id: string; email: string };
type PipelineMessage = { agent: Agent; status: AgentState | "log"; message: string };
type TaxReviewItem = { source: string; annual_amount: number; reason: string };
type AiAdvisory = {
  provider: "local" | "gemini";
  status: "local_only" | "personalized" | "fallback";
  headline: string;
  assessment: string;
  income_pathways: Array<{ name: string; approach: string; monthly_income_change: number; monthly_spend_change: number }>;
  next_actions: string[];
  cautions: string[];
};
type Result = {
  transactions: Array<{ occurred_at: string; description: string; amount: number | string; direction: "CR" | "DR"; channel: string; category: string }>;
  summary: { monthly_income: number; monthly_expenses: number; active_sips_total: number; category_summary: Record<string, number> };
  forecast: { forecast: Array<{ month: string; projected_balance: number; note?: string }>; runway_months: number; warnings: string[] };
  tax: { selected: { regime: string; gross_income: number; taxable_income: number; base_tax: number; rebate_87a: number; surcharge: number; cess: number; total_tax: number; deductions: Record<string, number>; notice: string; income_breakdown: { salary_income: number; other_taxable_income: number; review_required: TaxReviewItem[] } }; alternative: { regime: string; total_tax: number }; annual_difference: number };
  advisory: Array<{ title: string; body: string }>;
  plan: FinancialPlan;
  ai_advisory: AiAdvisory;
};

const initialStates: Record<Agent, AgentState> = { categorizer: "queued", forecaster: "queued", tax: "queued", advisor: "queued", ai: "queued" };
const IDLE_SESSION_TIMEOUT_MS = 15 * 60 * 1000;
const ANALYSIS_TIMEOUT_MS = 35 * 1000;
const fieldLabels: Record<string, string> = {
  available_balance: "Current available balance",
  monthly_savings_goal: "Monthly savings goal",
  monthly_income_growth_goal: "Income growth target",
  "tax_profile.gross_annual_income": "Monthly gross salary",
  "tax_profile.salary_income": "Monthly gross salary",
  transactions: "Financial inputs",
};

function Metric({ label, value, detail, status = "neutral" }: { label: string; value: string; detail?: string; status?: "neutral" | "positive" | "warning" }) {
  const tone = status === "positive" ? "text-emerald-600 dark:text-emerald-300" : status === "warning" ? "text-rose-600 dark:text-rose-300" : "";
  return <Card><CardContent className="p-4"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">{label}</p><p className={`mt-2 text-xl font-semibold tracking-tight ${tone}`}>{value}</p>{detail && <p className="mt-1 text-xs text-muted">{detail}</p>}</CardContent></Card>;
}

function decodeSse(buffer: string): { events: Array<{ event: string; data: unknown }>; remainder: string } {
  const chunks = buffer.split("\n\n"); const remainder = chunks.pop() || "";
  const events = chunks.flatMap(chunk => {
    const event = chunk.match(/^event:\s*(.+)$/m)?.[1]; const data = chunk.match(/^data:\s*(.+)$/m)?.[1];
    if (!event || !data) return [];
    try { return [{ event, data: JSON.parse(data) }]; } catch { return []; }
  });
  return { events, remainder };
}

type ValidationIssue = { field?: string; message?: string; code?: string; context?: Record<string, unknown> };
type ErrorResponse = { detail?: string; errors?: ValidationIssue[] };

function formatAmount(value: unknown) {
  const numeric = Number(value);
  return Number.isFinite(numeric) ? inr(numeric) : "the allowed limit";
}

function validationMessage(issues: ValidationIssue[]) {
  if (!issues.length) return "Please review the highlighted financial inputs and try again.";
  return issues.slice(0, 2).map(issue => {
    const field = fieldLabels[issue.field || ""] || "This field";
    if (issue.code === "less_than_equal") return `${field} cannot be more than ${formatAmount(issue.context?.le)}.`;
    if (issue.code === "greater_than_equal") return `${field} cannot be less than ${formatAmount(issue.context?.ge)}.`;
    if (issue.code?.includes("missing")) return `${field} is required.`;
    return `${field}: ${issue.message || "enter a valid value"}`;
  }).join(" ");
}

async function responseError(response: Response) {
  const body = await response.json().catch(() => ({})) as ErrorResponse;
  if (response.status === 401) return "Your secure session has ended. Sign in again, then rerun the analysis.";
  if (response.status === 403) return "Your security check expired. Refresh the page and try again.";
  if (response.status === 422) return validationMessage(body.errors || []);
  if (response.status >= 500) return "The analysis service had a temporary problem. Your inputs are still on this page—please try again.";
  return body.detail || `Analysis could not start (HTTP ${response.status}). Please try again.`;
}

export function Dashboard({ user, onLogout }: { user: User; onLogout: () => void }) {
  const [result, setResult] = useState<Result | null>(null);
  const [states, setStates] = useState(initialStates);
  const [logs, setLogs] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState("");
  const [lastPayload, setLastPayload] = useState<AnalysisPayload | null>(null);
  const [downloadingReport, setDownloadingReport] = useState(false);
  const abortController = useRef<AbortController | null>(null);
  const selectedTaxIsLower = result ? result.tax.selected.total_tax <= result.tax.alternative.total_tax : true;
  const effectiveTaxRate = result && result.tax.selected.gross_income > 0 ? (result.tax.selected.total_tax / result.tax.selected.gross_income) * 100 : 0;
  const estimatedMonthlyTax = result ? Math.round(result.tax.selected.total_tax / 12) : 0;

  async function runAnalysis(payload: AnalysisPayload) {
    abortController.current?.abort();
    const controller = new AbortController();
    abortController.current = controller;
    const timeout = window.setTimeout(() => controller.abort(), ANALYSIS_TIMEOUT_MS);
    setLastPayload(payload); setRunning(true); setError(""); setResult(null); setLogs([]); setStates(initialStates);
    try {
      const token = await csrf();
      const response = await fetch(`${apiBase}/api/v1/analysis/stream`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json", "X-CSRF-Token": token },
        body: JSON.stringify(payload), signal: controller.signal,
      });
      if (!response.ok) throw new Error(await responseError(response));
      if (!response.body) throw new Error("Analysis started without a readable response. Please try again.");
      const reader = response.body.getReader(); const decoder = new TextDecoder(); let buffer = "";
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const parsed = decodeSse(buffer); buffer = parsed.remainder;
        for (const entry of parsed.events) {
          if (entry.event === "pipeline") {
            const message = entry.data as PipelineMessage;
            if (message.status !== "log") setStates(current => ({ ...current, [message.agent]: message.status }));
            setLogs(current => [...current, message.message].slice(-40));
          }
          if (entry.event === "result") setResult(entry.data as Result);
          if (entry.event === "error") throw new Error((entry.data as { detail: string }).detail);
        }
      }
    } catch (reason) {
      const message = reason instanceof DOMException && reason.name === "AbortError" ? "Analysis took longer than 35 seconds or was cancelled. Your inputs are still here—please try again." : reason instanceof Error ? reason.message : "Analysis failed. Please try again.";
      setError(message);
      setLogs(current => [...current, `Analysis stopped: ${message}`].slice(-40));
      setStates(current => ({ ...current, categorizer: current.categorizer === "queued" ? "error" : current.categorizer, advisor: current.advisor === "complete" ? "complete" : "error", ai: current.ai === "complete" ? "complete" : "error" }));
    } finally {
      window.clearTimeout(timeout);
      if (abortController.current === controller) abortController.current = null;
      setRunning(false);
    }
  }

  function cancelAnalysis() {
    abortController.current?.abort();
  }

  async function downloadReport() {
    if (!lastPayload || downloadingReport) return;
    setDownloadingReport(true);
    try {
      const token = await csrf();
      const response = await fetch(`${apiBase}/api/v1/analysis/report`, {
        method: "POST", credentials: "include", headers: { "Content-Type": "application/json", "X-CSRF-Token": token }, body: JSON.stringify(lastPayload),
      });
      if (!response.ok) throw new Error(await responseError(response));
      const report = await response.blob();
      if (report.type !== "application/pdf") throw new Error("The report service returned an invalid file. Please try again.");
      const url = URL.createObjectURL(report);
      const link = document.createElement("a");
      link.href = url; link.download = "finpilot-financial-plan.pdf"; document.body.appendChild(link); link.click(); link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 0);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Financial report could not be downloaded. Please try again.");
    } finally {
      setDownloadingReport(false);
    }
  }

  const logout = useCallback(async () => {
    try {
      await api<void>("/api/v1/auth/logout", { method: "POST" });
    } catch {
      // Local logout is still safe when the API is unavailable. The httpOnly
      // cookie cannot be cleared client-side, but it expires server-side.
    } finally {
      onLogout();
    }
  }, [onLogout]);

  useEffect(() => {
    let timer = window.setTimeout(() => { void logout(); }, IDLE_SESSION_TIMEOUT_MS);
    const resetTimer = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => { void logout(); }, IDLE_SESSION_TIMEOUT_MS);
    };
    const activityEvents = ["pointerdown", "keydown", "touchstart", "scroll"] as const;
    activityEvents.forEach(event => window.addEventListener(event, resetTimer, { passive: true }));
    return () => {
      window.clearTimeout(timer);
      activityEvents.forEach(event => window.removeEventListener(event, resetTimer));
    };
  }, [logout]);

  return <main className="mx-auto max-w-7xl px-5 py-6 lg:px-8">
    <header className="mb-7 flex items-start justify-between border-b border-line pb-5"><div><p className="text-xs font-semibold uppercase tracking-[0.16em] text-muted">FinPilot / command center</p><h1 className="mt-2 text-2xl font-semibold tracking-tight">Financial operations dashboard</h1><p className="mt-1 text-sm text-muted">Authenticated as {user.email}</p></div><div className="flex flex-wrap justify-end gap-2">{result && <Button disabled={downloadingReport} onClick={() => void downloadReport()} variant="secondary">{downloadingReport ? "Generating PDF…" : "Download FinPilot PDF"}</Button>}<Button variant="secondary" onClick={() => void logout()}>Sign out</Button></div></header>
    {error && <div aria-live="assertive" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-700" role="alert"><p>{error}</p>{lastPayload && <Button onClick={() => void runAnalysis(lastPayload)} type="button" variant="secondary">Try again</Button>}</div>}
    <FinancialProfileForm onRun={runAnalysis} running={running} />
    <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5"><Metric label="Monthly income" value={result ? inr(result.summary.monthly_income) : "—"} detail="Money credited in the analysis" /><Metric label="Monthly free cash flow" status={result && result.plan.monthly_surplus < 0 ? "warning" : "positive"} value={result ? `${result.plan.monthly_surplus < 0 ? "−" : ""}${inr(Math.abs(result.plan.monthly_surplus))}` : "—"} detail={result ? "after recurring costs and SIPs" : undefined} /><Metric label="Savings rate" status={result && result.plan.savings_rate >= 20 ? "positive" : "neutral"} value={result ? `${result.plan.savings_rate}%` : "—"} detail={result ? `${result.plan.goal_progress}% of your goal covered` : undefined} /><Metric label="Emergency fund coverage" status={result && result.forecast.runway_months < 3 ? "warning" : "neutral"} value={result ? `${result.forecast.runway_months.toFixed(1)} months` : "—"} detail="current reserve ÷ monthly commitments" /><Metric label="Estimated tax" value={result ? inr(result.tax.selected.total_tax) : "—"} detail={result ? `${result.tax.selected.regime} regime · annual` : undefined} /></div>
    <div className="mt-5"><Pipeline states={states} logs={logs} />{running && <div className="mt-3 flex justify-end"><Button onClick={cancelAnalysis} type="button" variant="secondary">Cancel analysis</Button></div>}</div>
    {result && <FinancialInsights forecast={result.forecast.forecast} plan={result.plan} summary={result.summary} />}
    {result && <Card className="mt-5 overflow-hidden border-violet-500/25 bg-gradient-to-br from-violet-500/[0.08] via-surface to-sky-500/[0.06]"><CardHeader><div className="flex flex-wrap items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">FinPilot AI strategist</p><p className="mt-1 text-sm text-muted">Personalized income-path options with the deterministic financial plan kept as the source of truth.</p></div><span className="rounded-full bg-violet-500/10 px-2.5 py-1 text-xs font-semibold text-violet-700 dark:text-violet-300">{result.ai_advisory.provider === "gemini" ? "Gemini personalized" : "Local explainable AI"}</span></div></CardHeader><CardContent><div className="grid gap-5 xl:grid-cols-[1.2fr_1fr]"><div><h2 className="text-lg font-semibold">{result.ai_advisory.headline}</h2><p className="mt-2 text-sm leading-6 text-muted">{result.ai_advisory.assessment}</p><div className="mt-4 grid gap-3 sm:grid-cols-2">{result.ai_advisory.income_pathways.map(pathway => <article className="rounded-lg border border-line bg-surface/70 p-3" key={pathway.name}><p className="text-sm font-semibold">{pathway.name}</p><p className="mt-1 text-xs leading-5 text-muted">{pathway.approach}</p><p className="mt-3 text-xs"><span className="text-muted">Income:</span> <strong>+{inr(pathway.monthly_income_change)}</strong> <span className="ml-2 text-muted">Spend:</span> <strong>{pathway.monthly_spend_change < 0 ? "−" : "+"}{inr(Math.abs(pathway.monthly_spend_change))}</strong></p></article>)}</div></div><div className="space-y-4"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Suggested next moves</p><ol className="mt-2 space-y-2">{result.ai_advisory.next_actions.map((action, index) => <li className="flex gap-2 text-sm leading-5" key={action}><span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-violet-500/10 text-xs font-semibold text-violet-700 dark:text-violet-300">{index + 1}</span>{action}</li>)}</ol></div><div className="rounded-lg border border-amber-500/20 bg-amber-500/[0.07] p-3"><p className="text-xs font-semibold uppercase tracking-[0.12em] text-amber-800 dark:text-amber-200">Guardrails</p>{result.ai_advisory.cautions.map(caution => <p className="mt-2 text-xs leading-5 text-amber-900/80 dark:text-amber-100/80" key={caution}>{caution}</p>)}</div></div></div></CardContent></Card>}
    <div className="mt-5 grid gap-5 xl:grid-cols-2"><Card><CardHeader><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Fiduciary review</p><p className="mt-1 text-sm text-muted">Independent observations that explain the plan without selling a product.</p></CardHeader><CardContent>{result ? <div className="space-y-4">{result.advisory.map(item => <div className="border-l-2 border-sky-500/60 pl-3" key={item.title}><p className="text-sm font-medium">{item.title}</p><p className="mt-1 text-sm leading-6 text-muted">{item.body}</p></div>)}</div> : <p className="text-sm text-muted">Rules-based observations appear here after the pipeline completes.</p>}</CardContent></Card>
      <Card><CardHeader><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Automatic tax recommendation · TY 2026–27</p><p className="mt-1 text-sm text-muted">A separate annual estimate, kept distinct from your monthly cash plan.</p></CardHeader><CardContent>{result ? <><div className="flex items-end justify-between"><div><p className="text-sm text-muted">{selectedTaxIsLower ? "Lower-estimate" : "Selected"} {result.tax.selected.regime} regime</p><p className="mt-1 text-xl font-semibold">{inr(result.tax.selected.total_tax)}</p></div><div className="text-right text-sm"><p className="text-muted">Other regime</p><p className="mt-1 font-medium">{inr(result.tax.alternative.total_tax)}</p></div></div><div className="mt-4 grid grid-cols-2 gap-3 rounded-md bg-slate-500/[0.05] p-3 text-sm"><div><p className="text-xs text-muted">Effective tax rate</p><p className="mt-1 font-semibold">{effectiveTaxRate.toFixed(1)}%</p></div><div><p className="text-xs text-muted">Estimated monthly tax</p><p className="mt-1 font-semibold">{inr(estimatedMonthlyTax)}</p></div></div><p className="mt-4 text-xs text-muted">Includes {inr(result.tax.selected.income_breakdown.salary_income)} salary and {inr(result.tax.selected.income_breakdown.other_taxable_income)} other taxable income.</p><details className="mt-4 rounded-md border border-line p-3"><summary className="cursor-pointer text-sm font-medium">View full tax calculation</summary><dl className="mt-3 grid gap-x-4 gap-y-2 text-xs sm:grid-cols-2">{[["Gross income", result.tax.selected.gross_income], ["Standard deduction", result.tax.selected.deductions.standard_deduction], ["Section 80C applied", result.tax.selected.deductions["80c"]], ["Section 80D applied", result.tax.selected.deductions["80d"]], ["NPS 80CCD(1B)", result.tax.selected.deductions["80ccd_1b"]], ["Employer NPS", result.tax.selected.deductions["80ccd_2_employer_nps"]], ["Taxable income", result.tax.selected.taxable_income], ["Slab tax", result.tax.selected.base_tax], ["87A rebate", result.tax.selected.rebate_87a], ["Surcharge", result.tax.selected.surcharge], ["Cess", result.tax.selected.cess]].map(([label, value]) => <div className="flex justify-between gap-2" key={String(label)}><dt className="text-muted">{label}</dt><dd className="font-medium">{inr(Number(value))}</dd></div>)}</dl></details>{result.tax.selected.income_breakdown.review_required.map(item => <p className="mt-2 rounded bg-amber-50 p-2 text-xs text-amber-800" key={item.source}>Review {item.source.replaceAll("_", " ")} ({inr(item.annual_amount)}): {item.reason}</p>)}<p className="mt-4 text-xs leading-5 text-muted">{result.tax.selected.notice}</p></> : <p className="text-sm text-muted">The app automatically compares the new and old regimes from salary and any optional income source you add.</p>}</CardContent></Card></div>
    <Card className="mt-5"><CardHeader><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Parsed transaction feed</p></CardHeader><CardContent><div className="overflow-x-auto"><table className="w-full min-w-[620px] text-left text-sm"><thead className="border-b border-line text-xs uppercase tracking-wide text-muted"><tr><th className="pb-3 font-medium">Date</th><th className="pb-3 font-medium">Description</th><th className="pb-3 font-medium">Category</th><th className="pb-3 text-right font-medium">Amount</th></tr></thead><tbody>{(result?.transactions || []).slice(0, 12).map(item => <tr className="border-b border-line/60" key={`${item.occurred_at}-${item.description}`}><td className="py-3 text-muted">{new Date(item.occurred_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}</td><td className="py-3">{item.description}</td><td className="py-3 text-muted">{item.category}</td><td className="py-3 text-right">{item.direction === "DR" ? "−" : "+"}{inr(Number(item.amount))}</td></tr>)}{!result && <tr><td className="py-6 text-muted" colSpan={4}>No transaction feed has been analyzed in this session.</td></tr>}</tbody></table></div></CardContent></Card>
    <p className="mt-6 text-xs leading-5 text-muted">For security, inactive sessions end after 15 minutes. Financial output is informational and not tax, investment, credit, or legal advice. Confirm filing positions with a Chartered Accountant and assess investments against your own risk capacity. Transaction persistence is AES-256-GCM encrypted; browser-to-service transit requires HTTPS in production.</p>
  </main>;
}
