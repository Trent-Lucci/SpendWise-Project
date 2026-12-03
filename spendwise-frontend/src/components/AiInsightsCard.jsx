export default function AiInsightsCard({ analysis }) {
  if (!analysis) return null;

  return (
    <div className="mt-6 p-6 rounded-xl bg-slate-900/90 border border-teal-500/30 text-white space-y-6 shadow-xl">
      
      {/* Top Header & Health Score Badge */}
      <div className="flex justify-between items-center border-b border-slate-800 pb-4">
        <div>
          <span className="text-xs uppercase tracking-wider text-teal-400 font-semibold">Analysis Summary</span>
          <h3 className="text-lg font-bold text-white mt-1">{analysis.headline}</h3>
        </div>
        <div className="flex flex-col items-center justify-center bg-teal-950/60 border border-teal-500/40 rounded-xl px-4 py-2">
          <span className="text-2xl font-black text-teal-300">{analysis.health_score}</span>
          <span className="text-[10px] text-slate-400 uppercase tracking-widest">Health Score</span>
        </div>
      </div>

      {/* Overview Summary */}
      <p className="text-slate-300 text-sm leading-relaxed">{analysis.summary}</p>

      {/* Key Behavior Patterns */}
      {analysis.key_patterns && analysis.key_patterns.length > 0 && (
        <div className="bg-slate-950/50 rounded-lg p-4 border border-slate-800">
          <h4 className="text-xs font-semibold text-teal-400 uppercase tracking-wider mb-2">Detected Spending Patterns</h4>
          <ul className="space-y-1.5 text-sm text-slate-300">
            {analysis.key_patterns.map((pattern, idx) => (
              <li key={idx} className="flex items-start gap-2">
                <span className="text-teal-400 font-bold">•</span>
                <span>{pattern}</span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Action Plan / Category Caps */}
      {analysis.action_plan && analysis.action_plan.length > 0 && (
        <div className="space-y-3">
          <h4 className="text-xs font-semibold text-teal-400 uppercase tracking-wider">Recommended Category Adjustments</h4>
          <div className="grid gap-3">
            {analysis.action_plan.map((item, idx) => (
              <div key={idx} className="bg-slate-950/70 p-4 rounded-lg border border-slate-800/80 flex flex-col md:flex-row justify-between items-start md:items-center gap-3">
                <div className="space-y-1">
                  <span className="font-semibold text-white">{item.category}</span>
                  <p className="text-xs text-slate-400">{item.tip}</p>
                </div>
                <div className="text-right flex items-center gap-4">
                  <div>
                    <div className="text-xs text-slate-400 line-through">{item.current_spend}</div>
                    <div className="text-sm font-bold text-teal-300">{item.recommended_cap}</div>
                  </div>
                  <div className="bg-teal-950 text-teal-300 text-xs px-2.5 py-1 rounded-md font-medium border border-teal-800/50">
                    Save {item.potential_savings}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Footer / Closing Nudge */}
      <div className="pt-2 border-t border-slate-800 flex justify-between items-center text-xs text-slate-400">
        <span>Total Projected Savings: <strong className="text-teal-300">{analysis.total_projected_savings}</strong></span>
        <span className="italic">{analysis.closing_nudge}</span>
      </div>

    </div>
  );
}