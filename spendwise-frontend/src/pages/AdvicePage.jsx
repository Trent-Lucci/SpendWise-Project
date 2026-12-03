import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Lightbulb, Sparkles, RefreshCw, ShieldCheck, MessageSquarePlus, AlertCircle } from 'lucide-react';
import {
  EXPENSE_CATEGORY_NAMES,
  INCOME_CATEGORY_NAMES,
  getCategoryBadgeClasses,
  resolveCanonicalCategory,
} from '../config/categories';

const FOLLOW_UP_PROMPTS = [
  'Where can I cut KES 20,000?',
  'Which subscriptions should I review?',
  'What is my highest expense category?',
];

const ALLOWED_CATEGORIES = new Set([...EXPENSE_CATEGORY_NAMES, ...INCOME_CATEGORY_NAMES]);

const formatKES = (val) => {
  const num = Number(val);
  const safe = Number.isFinite(num) ? num : 0;
  return `KES ${safe.toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
};

// Build compact, privacy-safe summary without PII or full raw row dumps
const buildTransactionSummary = (transactions = []) => {
  const safeList = Array.isArray(transactions) ? transactions : [];
  const byCategory = {};
  const byMonth = {};
  const descriptionSamples = new Set();

  let totalIncomeKES = 0;
  let totalExpenseKES = 0;

  safeList.forEach((tx) => {
    const amt = Math.abs(Number(tx.amount) || 0);
    const type = String(tx.type || '').trim().toLowerCase() === 'income' ? 'income' : 'expense';
    const canonicalCat =
      resolveCanonicalCategory(tx.category_name || tx.category, type) ||
      (type === 'income' ? 'Other Income' : 'Other Expense');

    const dateStr = tx.transaction_date ? String(tx.transaction_date).split(' ')[0] : '';
    const monthKey = /^\d{4}-\d{2}/.test(dateStr) ? dateStr.slice(0, 7) : 'Unknown';

    if (!byMonth[monthKey]) {
      byMonth[monthKey] = { month: monthKey, income_kes: 0, expense_kes: 0 };
    }

    if (type === 'income') {
      totalIncomeKES += amt;
      byMonth[monthKey].income_kes += amt;
    } else {
      totalExpenseKES += amt;
      byMonth[monthKey].expense_kes += amt;

      if (!byCategory[canonicalCat]) {
        byCategory[canonicalCat] = { category: canonicalCat, total_kes: 0, count: 0 };
      }
      byCategory[canonicalCat].total_kes += amt;
      byCategory[canonicalCat].count += 1;
    }

    const cleanTitle = String(tx.title || '')
      .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted]')
      .replace(/\b\d{6,}\b/g, '[redacted]')
      .trim();
    if (cleanTitle && descriptionSamples.size < 25) {
      descriptionSamples.add(cleanTitle);
    }
  });

  const categoryTotals = Object.values(byCategory).sort((a, b) => b.total_kes - a.total_kes);
  const monthlyTotals = Object.values(byMonth).sort((a, b) => a.month.localeCompare(b.month));

  return {
    transaction_count: safeList.length,
    total_income_kes: Number(totalIncomeKES.toFixed(2)),
    total_expense_kes: Number(totalExpenseKES.toFixed(2)),
    category_totals: categoryTotals,
    monthly_totals: monthlyTotals,
    sample_descriptions: Array.from(descriptionSamples),
  };
};

// Safely parse model output (including JSON fenced in markdown or malformed strings)
const parseStructuredInsights = (rawPayload, summary) => {
  let parsed = rawPayload;
  if (typeof rawPayload === 'string') {
    const cleaned = rawPayload.replace(/```json|```/gi, '').trim();
    try {
      parsed = JSON.parse(cleaned);
    } catch {
      parsed = null;
    }
  }

  const rawList = Array.isArray(parsed?.insights)
    ? parsed.insights
    : Array.isArray(parsed?.action_plan)
      ? parsed.action_plan
      : [];

  const normalizedInsights = rawList
    .map((item) => {
      if (!item || typeof item !== 'object') return null;
      const resolvedCat =
        resolveCanonicalCategory(item.category, null) ||
        (ALLOWED_CATEGORIES.has(item.category) ? item.category : 'Other Expense');
      const catName = ALLOWED_CATEGORIES.has(resolvedCat) ? resolvedCat : 'Other Expense';

      const rawImpact =
        item.estimated_kes_impact ??
        (typeof item.potential_savings === 'string'
          ? Number(item.potential_savings.replace(/[^0-9.]/g, ''))
          : 0);

      const finding = String(item.finding || item.tip || '').trim();
      const suggestedAction = String(item.suggested_action || item.tip || '').trim();
      const title = String(item.title || `${catName} Insight`).trim();

      if (!finding && !suggestedAction) return null;

      return {
        title,
        finding: finding || 'Based on your recorded category totals.',
        estimated_kes_impact: Number.isFinite(Number(rawImpact)) ? Math.abs(Number(rawImpact)) : 0,
        suggested_action: suggestedAction || 'Review recent transactions in this category.',
        category: catName,
      };
    })
    .filter(Boolean);

  // Fallback derived strictly from provided summary data (never inventing external figures)
  if (normalizedInsights.length === 0) {
    if (summary.category_totals.length > 0) {
      return summary.category_totals.slice(0, 3).map((catEntry) => ({
        title: `${catEntry.category} Spending Summary`,
        finding: `Recorded ${formatKES(catEntry.total_kes)} across ${catEntry.count} expense item(s).`,
        estimated_kes_impact: 0,
        suggested_action: `Review ${catEntry.category} entries to identify discretionary spend.`,
        category: catEntry.category,
      }));
    }

    return [
      {
        title: 'Transaction Summary Ready',
        finding: `Analyzed ${summary.transaction_count} transaction(s) with total expenses of ${formatKES(summary.total_expense_kes)}.`,
        estimated_kes_impact: 0,
        suggested_action: 'Add or import expense transactions to see category-level savings opportunities.',
        category: 'Other Expense',
      },
    ];
  }

  return normalizedInsights;
};

const buildGeminiPrompt = (summary, followUpQuestion = '') => {
  const schemaInstruction = [
    'You are the SpendWise financial assistant for a KES-denominated personal finance app.',
    'Use ONLY the provided transaction summary JSON. Never invent figures, balances, or transactions not present in the summary.',
    'Return ONLY valid JSON matching this exact schema:',
    '{"headline": string, "summary": string, "health_score": number, "insights": [{"title": string, "finding": string, "estimated_kes_impact": number, "suggested_action": string, "category": string}], "follow_up_answer": string | null}',
    `Allowed category values: ${Array.from(ALLOWED_CATEGORIES).join(', ')}.`,
    'estimated_kes_impact must be a monthly KES number derived strictly from the provided figures (0 if not derivable).',
  ].join('\n');

  const payloadBlock = `Transaction Summary:\n${JSON.stringify(summary)}`;
  return followUpQuestion
    ? `${schemaInstruction}\n\n${payloadBlock}\n\nFollow-up Question: ${followUpQuestion}`
    : `${schemaInstruction}\n\n${payloadBlock}`;
};

export const AdvicePage = ({ transactions = [], theme = 'light' }) => {
  const isDark = theme === 'dark';

  const userKey = useMemo(() => {
    const uid =
      localStorage.getItem('user_id') ||
      localStorage.getItem('spendwise_user_id') ||
      'guest';
    return `spendwise_advice_cache_${uid}`;
  }, []);

  const summary = useMemo(() => buildTransactionSummary(transactions), [transactions]);

  const [loading, setLoading] = useState(false);
  const [insights, setInsights] = useState([]);
  const [metaText, setMetaText] = useState({ headline: '', summaryText: '', healthScore: null });
  const [generatedAt, setGeneratedAt] = useState(null);
  const [error, setError] = useState(null);

  const [followUpInput, setFollowUpInput] = useState('');
  const [followUpLoading, setFollowUpLoading] = useState(false);
  const [followUpAnswer, setFollowUpAnswer] = useState(null);
  const [activeFollowUpQuestion, setActiveFollowUpQuestion] = useState('');

  const autoTriggeredRef = useRef(false);

  const persistCache = useCallback(
    (nextInsights, nextMeta, ts) => {
      try {
        localStorage.setItem(
          userKey,
          JSON.stringify({
            generatedAt: ts,
            txCount: summary.transaction_count,
            totalExpenseKES: summary.total_expense_kes,
            insights: nextInsights,
            meta: nextMeta,
          })
        );
      } catch {
        // Ignore storage quota errors
      }
    },
    [userKey, summary.transaction_count, summary.total_expense_kes]
  );

  const runAnalysis = useCallback(
    async ({ force = false, followUp = '' } = {}) => {
      const isFollowUp = Boolean(followUp && followUp.trim());
      if (isFollowUp) {
        setFollowUpLoading(true);
        setActiveFollowUpQuestion(followUp.trim());
      } else {
        setLoading(true);
        setError(null);
      }

      const promptText = buildGeminiPrompt(summary, followUp.trim());

      try {
        const response = await fetch('/api/ai_analysis.php', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            summary,
            follow_up: followUp.trim() || null,
            prompt: promptText,
          }),
        });

        if (!response.ok) {
          throw new Error('Failed to reach Gemini analysis endpoint.');
        }

        const data = await response.json();
        if (data?.status === 'error') {
          throw new Error(data.message || 'Analysis returned an error.');
        }

        const parsedList = parseStructuredInsights(data, summary);
        const nowIso = data?.generated_at || new Date().toISOString();
        const nextMeta = {
          headline: String(data?.headline || 'Spending & Savings Breakdown').trim(),
          summaryText: String(
            data?.summary ||
              `Reviewed ${summary.transaction_count} transaction(s) totaling ${formatKES(summary.total_expense_kes)} in expenses.`
          ).trim(),
          healthScore: typeof data?.health_score === 'number' ? data.health_score : null,
        };

        if (!isFollowUp || force) {
          setInsights(parsedList);
          setMetaText(nextMeta);
          setGeneratedAt(nowIso);
          persistCache(parsedList, nextMeta, nowIso);
        }

        if (isFollowUp) {
          const answerText =
            data?.follow_up_answer ||
            (parsedList[0]
              ? `${parsedList[0].finding} ${parsedList[0].suggested_action}`
              : 'No additional details available from your summary.');
          setFollowUpAnswer(String(answerText));
        }
      } catch (err) {
        console.error('Advice generation error:', err);
        setError(
          'Could not load insights right now. Verify your backend server is running and click Retry.'
        );
      } finally {
        if (isFollowUp) {
          setFollowUpLoading(false);
        } else {
          setLoading(false);
        }
      }
    },
    [summary, persistCache]
  );

  // On mount or when meaningful transaction shifts occur: load cache or auto-generate
  useEffect(() => {
    if (autoTriggeredRef.current) return;
    autoTriggeredRef.current = true;

    try {
      const rawCache = localStorage.getItem(userKey);
      if (rawCache) {
        const parsed = JSON.parse(rawCache);
        const cachedCount = Number(parsed?.txCount) || 0;
        const cachedExpense = Number(parsed?.totalExpenseKES) || 0;
        const countDelta = Math.abs(summary.transaction_count - cachedCount);
        const expenseDeltaPct =
          cachedExpense > 0 ? Math.abs(summary.total_expense_kes - cachedExpense) / cachedExpense : 0;

        const isStale = countDelta >= 5 || expenseDeltaPct >= 0.05;
        if (!isStale && Array.isArray(parsed?.insights) && parsed.insights.length > 0 && parsed?.generatedAt) {
          setInsights(parsed.insights);
          setMetaText(parsed.meta || { headline: 'Cached Insights', summaryText: '', healthScore: null });
          setGeneratedAt(parsed.generatedAt);
          return;
        }
      }
    } catch {
      // Fall through to fresh generation
    }

    void runAnalysis({ force: true });
  }, [userKey, summary.transaction_count, summary.total_expense_kes, runAnalysis]);

  const cardSurface = isDark
    ? 'bg-slate-900/60 backdrop-blur-xl border-teal-500/20 text-slate-100 shadow-2xl shadow-black/40 ring-1 ring-white/5'
    : 'bg-white border-slate-200/80 text-slate-900';

  return (
    <div className="space-y-6">
      {/* Header & Regenerate */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className={`text-2xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
            Smart Financial Advice
          </h1>
          <p className={`text-xs mt-1 ${isDark ? 'text-slate-400' : 'text-slate-500'}`}>
            Gemini-powered savings opportunities grounded in your summarized KES transactions.
          </p>
        </div>

        <button
          type="button"
          onClick={() => runAnalysis({ force: true })}
          disabled={loading}
          className="flex w-full sm:w-auto shrink-0 items-center justify-center gap-2 bg-teal-600 hover:bg-teal-500 focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:ring-offset-2 text-white font-semibold py-2.5 px-5 rounded-xl text-xs transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{loading ? 'Generating...' : 'Regenerate'}</span>
        </button>
      </div>

      {/* Privacy Note */}
      <div
        className={`p-4 rounded-2xl border flex items-start gap-3 text-xs ${
          isDark
            ? 'bg-slate-900/70 border-slate-800 text-slate-300'
            : 'bg-slate-50 border-slate-200/80 text-slate-700'
        }`}
      >
        <ShieldCheck className="w-4 h-4 text-teal-500 shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          <p className="font-bold">Privacy &amp; Data Scope</p>
          <p className={isDark ? 'text-slate-400' : 'text-slate-600'}>
            Sent to AI: aggregated category totals, monthly income/expense totals, and up to 25 sanitized transaction descriptions. Not sent: your name, email, account numbers, passwords, or full raw transaction rows.
          </p>
        </div>
      </div>

      {/* Error State with Retry */}
      {error && (
        <div
          role="alert"
          className={`p-4 rounded-2xl border flex flex-wrap items-center justify-between gap-3 text-xs ${
            isDark
              ? 'bg-rose-950/40 border-rose-800/60 text-rose-200'
              : 'bg-rose-50 border-rose-200 text-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
          <button
            type="button"
            onClick={() => runAnalysis({ force: true })}
            className="px-3 py-1.5 rounded-xl font-bold bg-rose-600 hover:bg-rose-500 text-white cursor-pointer"
          >
            Retry
          </button>
        </div>
      )}

      {/* Main Advice Container */}
      <div className={`p-5 sm:p-8 rounded-3xl border shadow-xs space-y-6 ${cardSurface}`}>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b pb-5 border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-3">
            <div
              className={`p-3 rounded-2xl border ${
                isDark
                  ? 'bg-teal-500/10 border-teal-400/20 text-teal-300'
                  : 'bg-teal-50 border-teal-100 text-teal-600'
              }`}
            >
              <Lightbulb className="w-5 h-5" />
            </div>
            <div>
              <h2 className={`text-base font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>
                {metaText.headline || 'Structured Savings Insights'}
              </h2>
              <p className="text-xs text-slate-400">
                {generatedAt
                  ? `Last generated: ${new Date(generatedAt).toLocaleString()}`
                  : 'Preparing insights from your transaction summary'}
              </p>
            </div>
          </div>

          {metaText.healthScore != null && (
            <div
              className={`px-4 py-2 rounded-2xl border text-right tabular-nums ${
                isDark ? 'bg-slate-950/60 border-teal-500/30' : 'bg-teal-50/60 border-teal-200'
              }`}
            >
              <p className="text-[10px] uppercase tracking-wider text-slate-400">Health Score</p>
              <p className="text-base font-black text-teal-500">
                {metaText.healthScore} <span className="text-xs font-normal text-slate-400">/ 100</span>
              </p>
            </div>
          )}
        </div>

        {/* Loading Skeleton Cards */}
        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4" aria-busy="true" aria-label="Loading insights">
            {[1, 2, 3, 4].map((skeletonIdx) => (
              <div
                key={skeletonIdx}
                className={`p-5 rounded-2xl border space-y-3 animate-pulse ${
                  isDark ? 'bg-slate-950/40 border-slate-800' : 'bg-slate-50 border-slate-200'
                }`}
              >
                <div className="h-4 w-2/3 rounded-md bg-slate-300/60 dark:bg-slate-700/60" />
                <div className="h-3 w-full rounded-md bg-slate-300/40 dark:bg-slate-800" />
                <div className="h-3 w-4/5 rounded-md bg-slate-300/40 dark:bg-slate-800" />
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-4">
            {metaText.summaryText && (
              <p className={`text-xs sm:text-sm leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                {metaText.summaryText}
              </p>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {insights.map((ins, idx) => (
                <article
                  key={`${ins.category}-${idx}`}
                  className={`p-5 rounded-2xl border flex flex-col justify-between gap-4 ${
                    isDark
                      ? 'bg-slate-950/50 border-slate-800 text-slate-100'
                      : 'bg-slate-50/70 border-slate-200 text-slate-900'
                  }`}
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="text-sm font-bold">{ins.title}</h3>
                      <span
                        className={`inline-block px-2.5 py-0.5 rounded-md text-[11px] font-semibold ring-1 shrink-0 ${getCategoryBadgeClasses(
                          ins.category,
                          isDark
                        )}`}
                      >
                        {ins.category}
                      </span>
                    </div>

                    <p className={`text-xs leading-relaxed ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      {ins.finding}
                    </p>
                  </div>

                  <div className="space-y-2.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] text-slate-400">Est. Monthly Impact</span>
                      <span className="px-2.5 py-1 rounded-lg text-xs font-bold tabular-nums bg-teal-500/15 text-teal-600 dark:text-teal-300">
                        {formatKES(ins.estimated_kes_impact)} / mo
                      </span>
                    </div>
                    <p className={`text-xs font-medium ${isDark ? 'text-teal-200' : 'text-slate-800'}`}>
                      Action: {ins.suggested_action}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}

        {/* Follow-up Prompt Chips & Custom Question */}
        <div className="pt-4 border-t border-slate-200/70 dark:border-slate-800 space-y-3">
          <div className="flex items-center gap-2 text-xs font-bold">
            <MessageSquarePlus className="w-4 h-4 text-teal-500" />
            <span>Ask a follow-up about your summary</span>
          </div>

          <div className="flex flex-wrap gap-2">
            {FOLLOW_UP_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={followUpLoading || loading}
                onClick={() => runAnalysis({ followUp: chip })}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors cursor-pointer disabled:opacity-50 ${
                  isDark
                    ? 'bg-slate-800/90 border-slate-700 text-slate-200 hover:border-teal-500/50'
                    : 'bg-slate-50 border-slate-200 text-slate-700 hover:border-teal-400'
                }`}
              >
                <Sparkles className="w-3 h-3 text-teal-500 inline mr-1.5" />
                {chip}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!followUpInput.trim()) return;
              void runAnalysis({ followUp: followUpInput.trim() });
              setFollowUpInput('');
            }}
            className="flex gap-2"
          >
            <label htmlFor="advice-followup-input" className="sr-only">
              Custom follow-up question
            </label>
            <input
              id="advice-followup-input"
              type="text"
              value={followUpInput}
              onChange={(e) => setFollowUpInput(e.target.value)}
              placeholder="Ask another question based on your summarized spending..."
              className={`flex-1 px-3.5 py-2 rounded-xl border text-xs ${
                isDark
                  ? 'bg-slate-800 border-slate-700 text-white placeholder-slate-400'
                  : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'
              }`}
            />
            <button
              type="submit"
              disabled={followUpLoading || loading || !followUpInput.trim()}
              className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-500 text-white disabled:opacity-50 cursor-pointer"
            >
              Ask
            </button>
          </form>

          {followUpLoading && (
            <p className="text-xs text-slate-400 animate-pulse">Answering follow-up question...</p>
          )}

          {followUpAnswer && !followUpLoading && (
            <div
              className={`p-4 rounded-2xl border text-xs space-y-1 ${
                isDark
                  ? 'bg-slate-950/60 border-teal-500/20 text-slate-200'
                  : 'bg-teal-50/50 border-teal-200/80 text-slate-800'
              }`}
            >
              {activeFollowUpQuestion && (
                <p className="font-bold text-teal-600 dark:text-teal-300">
                  Q: {activeFollowUpQuestion}
                </p>
              )}
              <p className="leading-relaxed">{followUpAnswer}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdvicePage;