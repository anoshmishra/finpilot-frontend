"use client";

import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn, inr } from "@/lib/utils";

type ForecastPoint = { month: string; projected_balance: number; note?: string };

export type FinancialPlan = {
  monthly_surplus: number;
  savings_goal: number;
  savings_gap: number;
  savings_rate: number;
  goal_progress: number;
  essential_total: number;
  flexible_total: number;
  committed_outflow: number;
  available_balance: number;
  emergency_target: number;
  emergency_gap: number;
  reserve_months: number;
  momentum: { score: number; label: string; surplus_points: number; reserve_points: number; flexibility_points: number };
  priority_budget: Array<{ label: string; amount: number; tone: "essential" | "investment" | "recurring" | "flexible" | "surplus"; description: string }>;
  actions: Array<{ priority: number; title: string; amount: number; body: string; kind: "urgent" | "goal" | "positive" | "reserve" | "flexible" | "income" }>;
  scenarios: Array<{ name: string; strategy: string; monthly_spend_change: number; monthly_income_change: number; monthly_goal_gap: number; outcome: string }>;
  wealth_projection: { current_liquid_balance: number; twelve_month_current_course: number; twelve_month_at_savings_goal: number; note: string };
};

const allocationColors = ["#38bdf8", "#818cf8", "#f59e0b", "#fb7185", "#2dd4bf", "#a78bfa", "#94a3b8", "#f97316"];
const budgetColors: Record<FinancialPlan["priority_budget"][number]["tone"], string> = {
  essential: "bg-sky-500",
  investment: "bg-indigo-500",
  recurring: "bg-slate-400",
  flexible: "bg-amber-400",
  surplus: "bg-emerald-500",
};
const actionStyles: Record<FinancialPlan["actions"][number]["kind"], { dot: string; badge: string }> = {
  urgent: { dot: "bg-rose-500", badge: "bg-rose-500/10 text-rose-700 dark:text-rose-300" },
  goal: { dot: "bg-sky-500", badge: "bg-sky-500/10 text-sky-700 dark:text-sky-300" },
  positive: { dot: "bg-emerald-500", badge: "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" },
  reserve: { dot: "bg-violet-500", badge: "bg-violet-500/10 text-violet-700 dark:text-violet-300" },
  flexible: { dot: "bg-amber-500", badge: "bg-amber-500/10 text-amber-700 dark:text-amber-300" },
  income: { dot: "bg-fuchsia-500", badge: "bg-fuchsia-500/10 text-fuchsia-700 dark:text-fuchsia-300" },
};

function compactInr(value: number) {
  return new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", notation: "compact", maximumFractionDigits: 1 }).format(value);
}

function AllocationDonut({ categories }: { categories: Array<[string, number]> }) {
  const total = categories.reduce((sum, [, amount]) => sum + amount, 0);
  const circumference = 2 * Math.PI * 52;
  let offset = 0;

  return <div className="grid gap-5 sm:grid-cols-[10.5rem_minmax(0,1fr)] sm:items-center">
    <div className="relative mx-auto h-40 w-40" aria-label="Spending allocation chart" role="img">
      <svg className="h-full w-full -rotate-90" viewBox="0 0 140 140">
        <circle cx="70" cy="70" fill="none" r="52" stroke="currentColor" strokeWidth="15" className="text-slate-100 dark:text-slate-800" />
        {categories.map(([category, amount], index) => {
          const portion = total ? amount / total : 0;
          const dash = portion * circumference;
          const circle = <circle cx="70" cy="70" fill="none" key={category} r="52" stroke={allocationColors[index % allocationColors.length]} strokeDasharray={`${dash} ${circumference - dash}`} strokeDashoffset={-offset} strokeLinecap="butt" strokeWidth="15" />;
          offset += dash;
          return circle;
        })}
      </svg>
      <div className="absolute inset-0 grid place-content-center text-center"><strong className="text-lg tracking-tight">{compactInr(total)}</strong><span className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted">monthly spend</span></div>
    </div>
    <div className="space-y-2.5">{categories.map(([category, amount], index) => <div className="flex items-center justify-between gap-3 text-sm" key={category}><span className="flex min-w-0 items-center gap-2"><i className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: allocationColors[index % allocationColors.length] }} /><span className="truncate">{category}</span></span><span className="shrink-0 font-medium">{inr(amount)} <span className="text-xs font-normal text-muted">{total ? Math.round((amount / total) * 100) : 0}%</span></span></div>)}</div>
  </div>;
}

function ForecastChart({ forecast }: { forecast: ForecastPoint[] }) {
  if (!forecast.length) return null;
  const width = 640;
  const height = 210;
  const padX = 28;
  const padTop = 18;
  const padBottom = 34;
  const values = forecast.map(point => point.projected_balance);
  const min = Math.min(...values, 0);
  const max = Math.max(...values, 1);
  const range = Math.max(max - min, 1);
  const x = (index: number) => padX + (index * (width - padX * 2)) / Math.max(forecast.length - 1, 1);
  const y = (value: number) => padTop + ((max - value) * (height - padTop - padBottom)) / range;
  const points = forecast.map((point, index) => `${x(index)},${y(point.projected_balance)}`).join(" ");
  const area = `${padX},${height - padBottom} ${points} ${x(forecast.length - 1)},${height - padBottom}`;
  const baseline = y(0);

  return <div className="-mx-2 overflow-x-auto pb-1"><svg aria-label="Six-month projected cash balance chart" className="h-[220px] min-w-[510px] w-full" role="img" viewBox={`0 0 ${width} ${height}`}>
    <defs><linearGradient id="cash-area" x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="#38bdf8" stopOpacity="0.32" /><stop offset="100%" stopColor="#38bdf8" stopOpacity="0.02" /></linearGradient></defs>
    {[0.2, 0.5, 0.8].map(level => <line key={level} x1={padX} x2={width - padX} y1={padTop + level * (height - padTop - padBottom)} y2={padTop + level * (height - padTop - padBottom)} stroke="currentColor" strokeDasharray="3 4" strokeOpacity="0.16" />)}
    {min < 0 && <line x1={padX} x2={width - padX} y1={baseline} y2={baseline} stroke="#fb7185" strokeDasharray="5 4" strokeOpacity="0.8" />}
    <polygon fill="url(#cash-area)" points={area} />
    <polyline fill="none" points={points} stroke="#38bdf8" strokeLinecap="round" strokeLinejoin="round" strokeWidth="3" />
    {forecast.map((point, index) => <g key={point.month}><circle cx={x(index)} cy={y(point.projected_balance)} fill="#0f172a" r="5" className="dark:fill-slate-100" /><circle cx={x(index)} cy={y(point.projected_balance)} fill="#38bdf8" r="3" /><text fill="currentColor" fontSize="10" textAnchor="middle" x={x(index)} y={height - 12}>{point.month.split(" ")[0]}</text></g>)}
    <text fill="currentColor" fontSize="10" opacity="0.65" x={padX} y={padTop + 2}>{compactInr(max)}</text>
    <text fill="currentColor" fontSize="10" opacity="0.65" x={padX} y={height - padBottom - 4}>{compactInr(min)}</text>
  </svg></div>;
}

function ProgressBar({ value, className = "bg-sky-500" }: { value: number; className?: string }) {
  return <div className="h-2 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800"><div className={cn("h-full rounded-full transition-all", className)} style={{ width: `${Math.max(0, Math.min(value, 100))}%` }} /></div>;
}

export function FinancialInsights({ summary, forecast, plan }: { summary: { category_summary: Record<string, number> }; forecast: ForecastPoint[]; plan: FinancialPlan }) {
  const categories = Object.entries(summary.category_summary).filter(([, amount]) => amount > 0).sort(([, left], [, right]) => right - left).slice(0, 7);
  const budgetBase = Math.max(plan.committed_outflow + Math.max(plan.monthly_surplus, 0), 1);
  const reserveProgress = plan.emergency_target ? Math.min((plan.available_balance / plan.emergency_target) * 100, 100) : 100;
  const scoreDash = 2 * Math.PI * 42;
  const savedTowardGoal = Math.max(plan.monthly_surplus, 0);
  const surplusDirection = plan.monthly_surplus < 0 ? "monthly shortfall" : "monthly free cash flow";

  return <section className="mt-5 space-y-5" aria-label="Personalized financial decision board">
    <Card className="overflow-hidden border-sky-500/20 bg-gradient-to-br from-sky-500/[0.08] via-surface to-violet-500/[0.07]">
      <CardContent className="p-5 lg:p-6"><div className="grid gap-6 lg:grid-cols-[minmax(0,1.7fr)_minmax(16rem,0.8fr)] lg:items-center">
        <div><div className="flex flex-wrap items-center gap-2"><span className="rounded-full bg-sky-500/10 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-sky-700 dark:text-sky-300">AI decision board</span><span className="text-xs text-muted">Transparent rules · based only on your inputs</span></div><h2 className="mt-3 text-xl font-semibold tracking-tight">Your money has a clear order of importance.</h2><p className="mt-2 max-w-2xl text-sm leading-6 text-muted">Fund living essentials and protection first, keep existing commitments visible, then direct the remaining cash to your emergency reserve and savings goal. The recommendations below show the exact monthly gap or amount to protect.</p><div className="mt-5 flex flex-wrap gap-2 text-xs font-medium"><span className="rounded-md border border-line bg-surface px-3 py-2">1 · Essentials</span><span className="rounded-md border border-line bg-surface px-3 py-2">2 · Commitments</span><span className="rounded-md border border-line bg-surface px-3 py-2">3 · Cash reserve</span><span className="rounded-md border border-line bg-surface px-3 py-2">4 · Savings goal</span><span className="rounded-md border border-line bg-surface px-3 py-2">5 · Flexible spend</span></div></div>
        <div className="rounded-xl border border-line/80 bg-surface/80 p-4"><div className="flex items-center gap-4"><svg aria-label={`Financial momentum score ${plan.momentum.score} out of 100`} className="h-20 w-20 -rotate-90" role="img" viewBox="0 0 100 100"><circle cx="50" cy="50" fill="none" r="42" stroke="currentColor" strokeWidth="9" className="text-slate-100 dark:text-slate-800" /><circle cx="50" cy="50" fill="none" r="42" stroke="#38bdf8" strokeDasharray={`${(plan.momentum.score / 100) * scoreDash} ${scoreDash}`} strokeLinecap="round" strokeWidth="9" /></svg><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Financial momentum</p><p className="mt-1 text-2xl font-semibold tracking-tight">{plan.momentum.score}<span className="text-sm text-muted">/100</span></p><p className="text-sm font-medium text-sky-700 dark:text-sky-300">{plan.momentum.label}</p></div></div><p className="mt-4 text-xs leading-5 text-muted">Not a credit score. It combines monthly free cash flow relative to your savings goal (up to 40 points), emergency fund coverage (up to 35), and flexible-spending headroom (up to 25).</p><p className="mt-1 text-xs text-muted">Current breakdown: free cash flow {plan.momentum.surplus_points}/40 · reserve {plan.momentum.reserve_points}/35 · flexibility {plan.momentum.flexibility_points}/25.</p></div>
      </div></CardContent>
    </Card>

    <div className="grid gap-5 xl:grid-cols-5">
      <Card className="xl:col-span-3"><CardHeader><div className="flex items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Priority budget route</p><p className="mt-1 text-sm text-muted">How this month’s income is allocated, in the order it should be protected.</p></div><p className={cn("text-right text-sm font-semibold", plan.monthly_surplus < 0 ? "text-rose-600 dark:text-rose-300" : "text-emerald-600 dark:text-emerald-300")}>{inr(Math.abs(plan.monthly_surplus))}<span className="ml-1 text-xs font-normal text-muted">{surplusDirection}</span></p></div></CardHeader><CardContent><div className="flex h-4 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">{plan.priority_budget.filter(item => item.amount > 0).map(item => <div aria-label={`${item.label}: ${inr(item.amount)}`} className={budgetColors[item.tone]} key={item.label} style={{ width: `${Math.max((item.amount / budgetBase) * 100, 1.5)}%` }} title={`${item.label}: ${inr(item.amount)}`} />)}</div><div className="mt-5 grid gap-3 sm:grid-cols-2">{plan.priority_budget.map(item => <div className="flex gap-3 rounded-lg border border-line/70 p-3" key={item.label}><i className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", budgetColors[item.tone])} /><div className="min-w-0"><div className="flex justify-between gap-3 text-sm"><span className="font-medium">{item.label}</span><span className="font-semibold">{item.amount < 0 ? "−" : ""}{inr(Math.abs(item.amount))}</span></div><p className="mt-1 text-xs leading-5 text-muted">{item.description}</p></div></div>)}</div></CardContent></Card>
      <Card className="xl:col-span-2"><CardHeader><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Goal & reserve guardrails</p></CardHeader><CardContent className="space-y-5"><div><div className="mb-2 flex items-baseline justify-between gap-3"><span className="text-sm font-medium">Monthly savings progress</span><span className="text-sm font-semibold">{plan.goal_progress}%</span></div><ProgressBar value={plan.goal_progress} /><p className="mt-2 text-xs leading-5 text-muted"><strong>{inr(savedTowardGoal)} saved / {inr(plan.savings_goal)} goal</strong> · {plan.goal_progress}% complete · {inr(plan.savings_gap)} remaining gap.</p></div><div><div className="mb-2 flex items-baseline justify-between gap-3"><span className="text-sm font-medium">Emergency fund coverage</span><span className="text-sm font-semibold">{plan.reserve_months.toFixed(1)} months</span></div><ProgressBar className="bg-violet-500" value={reserveProgress} /><div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs leading-5 text-muted"><span>Current reserve</span><strong className="text-right text-ink">{inr(plan.available_balance)}</strong><span>Target reserve</span><strong className="text-right text-ink">{inr(plan.emergency_target)}</strong><span>Remaining amount</span><strong className="text-right text-ink">{inr(plan.emergency_gap)}</strong><span>Coverage</span><strong className="text-right text-ink">{plan.reserve_months.toFixed(1)} months</strong></div></div><div className="rounded-md bg-slate-500/5 p-3 text-xs leading-5 text-muted">Use these as planning guardrails. Treat any flexible-spending reduction as achieved only after it is sustained for a full month.</div></CardContent></Card>
    </div>

    <div className="grid gap-5 xl:grid-cols-5">
      <Card className="xl:col-span-2"><CardHeader><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Spending allocation</p><p className="mt-1 text-sm text-muted">The largest slices are your first review points—not automatic cuts.</p></CardHeader><CardContent>{categories.length ? <AllocationDonut categories={categories} /> : <p className="text-sm text-muted">No spending categories are available yet.</p>}</CardContent></Card>
      <Card className="xl:col-span-3"><CardHeader><div className="flex items-start justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Six-month cash trajectory</p><p className="mt-1 text-sm text-muted">Projected balance after income, recurring bills, SIPs, and known insurance timing.</p></div><span className="rounded-full bg-sky-500/10 px-2.5 py-1 text-xs font-medium text-sky-700 dark:text-sky-300">Forecast</span></div></CardHeader><CardContent><ForecastChart forecast={forecast} />{forecast.some(point => point.note) && <div className="mt-3 flex flex-wrap gap-2">{forecast.filter(point => point.note).map(point => <span className="rounded-md bg-amber-500/10 px-2 py-1 text-xs text-amber-800 dark:text-amber-200" key={point.month}>{point.month}: {point.note}</span>)}</div>}</CardContent></Card>
    </div>

    <Card><CardHeader><div className="flex flex-wrap items-end justify-between gap-3"><div><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Personal action queue</p><p className="mt-1 text-sm text-muted">A ranked plan created from your balance, monthly cash flow, spending mix, and stated goals.</p></div><p className="text-xs text-muted">Amounts are monthly unless noted.</p></div></CardHeader><CardContent><div className="grid gap-3 lg:grid-cols-2">{plan.actions.map(action => { const style = actionStyles[action.kind]; return <article className="relative rounded-lg border border-line p-4" key={`${action.priority}-${action.title}`}><div className="flex items-start gap-3"><span className={cn("mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full", style.dot)} /><div className="min-w-0 flex-1"><div className="flex flex-wrap items-start justify-between gap-3"><div><span className={cn("rounded-full px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.1em]", style.badge)}>Priority {action.priority}</span><h3 className="mt-2 text-sm font-semibold">{action.title}</h3></div><span className="shrink-0 text-sm font-semibold">{inr(action.amount)}</span></div><p className="mt-2 text-sm leading-6 text-muted">{action.body}</p></div></div></article>; })}</div><div className="mt-5 grid gap-3 rounded-lg border border-line/80 bg-slate-500/[0.04] p-4 md:grid-cols-3"><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Read allocation</p><p className="mt-1 text-xs leading-5 text-muted">It shows where money goes now. Compare the biggest flexible slice with the savings gap.</p></div><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Read trajectory</p><p className="mt-1 text-xs leading-5 text-muted">It shows whether the cash buffer stays above a safer level after future commitments.</p></div><div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-muted">Use the queue</p><p className="mt-1 text-xs leading-5 text-muted">Act on one priority at a time, then rerun the analysis with actual spending next month.</p></div></div></CardContent></Card>

    <div className="grid gap-5 xl:grid-cols-5"><Card className="xl:col-span-2"><CardHeader><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Liquid net-worth path</p><p className="mt-1 text-sm text-muted">Cash and planned savings only—not a claim about investment returns.</p></CardHeader><CardContent className="space-y-4"><div><p className="text-xs text-muted">Current liquid balance</p><p className="mt-1 text-xl font-semibold">{inr(plan.wealth_projection.current_liquid_balance)}</p></div><div className="grid gap-3 sm:grid-cols-2"><div className="rounded-lg bg-slate-500/[0.06] p-3"><p className="text-xs text-muted">12 months · current course</p><p className="mt-1 font-semibold text-sky-700 dark:text-sky-300">{inr(plan.wealth_projection.twelve_month_current_course)}</p></div><div className="rounded-lg bg-emerald-500/[0.08] p-3"><p className="text-xs text-muted">12 months · savings goal</p><p className="mt-1 font-semibold text-emerald-700 dark:text-emerald-300">{inr(plan.wealth_projection.twelve_month_at_savings_goal)}</p></div></div><p className="text-xs leading-5 text-muted">{plan.wealth_projection.note}</p></CardContent></Card>
      <Card className="xl:col-span-3"><CardHeader><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">FinPilot local wealth AI · scenario lab</p><p className="mt-1 text-sm text-muted">Explainable options built from your cash flow. No external model or data sharing.</p></CardHeader><CardContent><div className="grid gap-3 sm:grid-cols-2">{plan.scenarios.map(option => <article className="rounded-lg border border-line p-3" key={option.name}><div className="flex items-start justify-between gap-3"><div><p className="text-sm font-semibold">{option.name}</p><p className="mt-1 text-xs leading-5 text-muted">{option.strategy}</p></div><span className="shrink-0 text-xs font-medium text-muted">Gap {inr(option.monthly_goal_gap)}</span></div><div className="mt-3 grid grid-cols-2 gap-2 text-xs"><div className="rounded bg-slate-500/[0.06] p-2"><span className="block text-muted">Spend change</span><strong>{option.monthly_spend_change < 0 ? "−" : ""}{inr(Math.abs(option.monthly_spend_change))}</strong></div><div className="rounded bg-slate-500/[0.06] p-2"><span className="block text-muted">Income change</span><strong>+{inr(option.monthly_income_change)}</strong></div></div><p className="mt-3 text-xs leading-5 text-muted">{option.outcome}</p></article>)}</div></CardContent></Card></div>
  </section>;
}
