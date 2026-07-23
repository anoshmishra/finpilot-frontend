import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export type Agent = "categorizer" | "forecaster" | "tax" | "advisor" | "ai";
export type AgentState = "queued" | "running" | "complete" | "error";

const labels: Record<Agent, string> = { categorizer: "Categorizer Agent", forecaster: "Cash Flow Forecaster", tax: "Tax Optimization Engine", advisor: "Fiduciary Advisor", ai: "FinPilot AI Strategist" };

export function Pipeline({ states, logs }: { states: Record<Agent, AgentState>; logs: string[] }) {
  const agents = Object.keys(labels) as Agent[];
  return <Card>
    <CardHeader><p className="text-xs font-semibold uppercase tracking-[0.14em] text-muted">Live agent pipeline</p></CardHeader>
    <CardContent className="space-y-5">
      <div className="grid gap-2 md:grid-cols-5">
        {agents.map((agent, index) => <div className="flex items-center gap-2 md:contents" key={agent}>
          <div className="rounded-md border border-line p-3 md:min-h-20">
            <div className="flex items-center gap-2"><span className={cn("h-2 w-2 rounded-full", states[agent] === "complete" ? "bg-emerald-500" : states[agent] === "running" ? "bg-amber-400 animate-pulse" : states[agent] === "error" ? "bg-red-500" : "bg-slate-300")} /><span className="text-xs text-muted">{states[agent]}</span></div>
            <p className="mt-2 text-sm font-medium">{labels[agent]}</p>
          </div>
          {index < agents.length - 1 && <div className="hidden h-px bg-line md:block" />}
        </div>)}
      </div>
      <div className="h-36 overflow-y-auto rounded-md bg-slate-950 p-3 font-mono text-xs leading-6 text-slate-300 dark:bg-black" aria-live="polite">
        {logs.length ? logs.map((log, index) => <p key={`${log}-${index}`}><span className="mr-2 text-slate-500">›</span>{log}</p>) : <p className="text-slate-500">Awaiting a secure analysis request.</p>}
      </div>
    </CardContent>
  </Card>;
}
