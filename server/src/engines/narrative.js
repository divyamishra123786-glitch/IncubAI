const { z } = require('zod');

const geminiReplySchema = z.object({
  summary: z.string().min(10).max(500),
  risks: z.array(z.string().min(3).max(160)).max(4),
  nextSteps: z.array(z.string().min(3).max(160)).max(4),
});

function buildTemplateNarrative({ alias = 'Startup A', probability, health, forecast }) {
  const pct = typeof probability === 'number' ? `${Math.round(probability * 100)}%` : 'N/A';
  const healthScore = health && typeof health.score === 'number' ? `${health.score}/100` : 'N/A';
  const p50 = forecast && forecast.runwayP50 !== undefined ? `${forecast.runwayP50} months` : 'unavailable';

  const risks =
    health && Array.isArray(health.flags) && health.flags.length > 0
      ? health.flags.slice(0, 3).map((f) => f.reason)
      : ['No immediate early-warning flags triggered from available metrics.'];

  const nextSteps = [
    'Review monthly burn and revenue assumptions with assigned mentor.',
    'Track milestone completion ahead of next cohort check-in.',
  ];

  return {
    provider: 'template',
    summary: `${alias} shows an estimated model score of ${pct}, a health score of ${healthScore}, and median projected runway of ${p50}. Decision support only.`,
    risks,
    nextSteps,
  };
}

/**
 * Generates an optional narrative summary from ONLY numeric facts and a generic alias.
 * Never sends emails, real startup names, or free text to external LLM providers.
 */
async function generateNarrative({
  alias = 'Startup A',
  probability = null,
  health = null,
  forecast = null,
  provider = 'template',
  geminiApiKey = '',
  geminiModel = 'gemini-2.0-flash',
  fetchFn = globalThis.fetch,
}) {
  const fallback = buildTemplateNarrative({ alias, probability, health, forecast });

  if (provider !== 'gemini' || !geminiApiKey || typeof fetchFn !== 'function') {
    return fallback;
  }

  // Strictly numeric facts + generic alias only
  const numericPayload = {
    alias,
    modelProbabilityPct: typeof probability === 'number' ? Math.round(probability * 100) : null,
    healthScore: health ? health.score : null,
    healthCategory: health ? health.category : null,
    flagCount: health && Array.isArray(health.flags) ? health.flags.length : 0,
    runwayP10: forecast ? forecast.runwayP10 : null,
    runwayP50: forecast ? forecast.runwayP50 : null,
    runwayP90: forecast ? forecast.runwayP90 : null,
    probSurvive12Months: forecast ? forecast.probSurvive12Months : null,
  };

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      geminiModel
    )}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;

    const prompt = `Summarize these startup metrics for ${alias} in JSON with keys "summary" (string), "risks" (array of strings), "nextSteps" (array of strings). Metrics: ${JSON.stringify(
      numericPayload
    )}`;

    const resp = await fetchFn(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: controller.signal,
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: { responseMimeType: 'application/json' },
      }),
    });

    if (!resp.ok) {
      return fallback;
    }

    const data = await resp.json();
    const rawText =
      data &&
      data.candidates &&
      data.candidates[0] &&
      data.candidates[0].content &&
      data.candidates[0].content.parts &&
      data.candidates[0].content.parts[0] &&
      data.candidates[0].content.parts[0].text;

    if (!rawText) return fallback;

    const parsedJson = JSON.parse(rawText);
    const validated = geminiReplySchema.safeParse(parsedJson);
    if (!validated.success) {
      return fallback;
    }

    return {
      provider: 'gemini',
      summary: validated.data.summary.slice(0, 500),
      risks: validated.data.risks.map((r) => r.slice(0, 160)),
      nextSteps: validated.data.nextSteps.map((s) => s.slice(0, 160)),
    };
  } catch (_err) {
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  generateNarrative,
  buildTemplateNarrative,
};
