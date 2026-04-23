/**
 * RationAI — Google Gemini AI Module
 * Uses Gemini 1.5 Flash via Google AI Studio REST API
 */

const GEMINI_MODEL = 'gemini-2.5-flash';
const GEMINI_API_BASE = 'https://generativelanguage.googleapis.com/v1beta/models';

function getApiKey() {
  return window.RATIONAI_CONFIG?.GEMINI_API_KEY || '';
}

/**
 * Core function to call Gemini API
 */
async function callGemini(prompt, maxTokens = 2000) {
  const key = getApiKey();
  if (!key || key === 'YOUR_GEMINI_API_KEY_HERE') {
    throw new Error(
      'Gemini API key missing. Open app.js and set GEMINI_API_KEY in RATIONAI_CONFIG.'
    );
  }

  const response = await fetch(
    `${GEMINI_API_BASE}/${GEMINI_MODEL}:generateContent?key=${key}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.3,
          maxOutputTokens: maxTokens,
          topP: 0.9,
          // Disable thinking for faster responses (gemini-2.5-flash supports this)
          thinkingConfig: { thinkingBudget: 0 },
        },
        safetySettings: [
          { category: 'HARM_CATEGORY_HARASSMENT',        threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_HATE_SPEECH',        threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_SEXUALLY_EXPLICIT',  threshold: 'BLOCK_NONE' },
          { category: 'HARM_CATEGORY_DANGEROUS_CONTENT',  threshold: 'BLOCK_NONE' },
        ],
      }),
    }
  );

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    if (response.status === 400) {
      throw new Error(errData.error?.message || '⚠️ Bad request — check your API key.');
    }
    if (response.status === 403) {
      throw new Error('🔑 API key invalid or Generative Language API not enabled in your Google Cloud project.');
    }
    if (response.status === 429) {
      throw new Error('⚠️ Rate limit reached. Please wait a moment and try again.');
    }
    throw new Error(errData.error?.message || `API error: ${response.status}`);
  }

  const data = await response.json();
  // gemini-2.5-flash: parts may be absent if all tokens were used for thinking
  const text = data.candidates?.[0]?.content?.parts?.find(p => p.text)?.text;
  if (!text) {
    const reason = data.candidates?.[0]?.finishReason;
    throw new Error(`No text in Gemini response (finishReason: ${reason || 'unknown'}). Try again.`);
  }
  return text.trim();
}

/* ─────────────────────────────────────────────
   FEATURE 2 — Demand Prediction
───────────────────────────────────────────── */
async function predictDemand(district) {
  const prompt = `You are an expert analyst for India's Public Distribution System (PDS). Analyze the district data below and predict grain requirement for NEXT MONTH.

District: ${district.name}, ${district.state}
Population: ${district.population.toLocaleString('en-IN')}
Active Beneficiaries: ${district.beneficiaries.toLocaleString('en-IN')}
Current Stock in Godowns: ${district.stockTonnes.toLocaleString('en-IN')} tonnes
Storage Capacity: ${district.capacityTonnes.toLocaleString('en-IN')} tonnes
Last Month Consumption: ${district.lastMonthConsumption.toLocaleString('en-IN')} tonnes
Current Season: ${district.season}
Rainfall vs Normal: ${district.rainfall}
Migration Status: ${district.migrationStatus}
Active Ration Shops: ${district.shopCount}

Provide a structured analysis with EXACTLY these labels:
PREDICTED DEMAND: [number] tonnes
CHANGE FROM LAST MONTH: [+/-]X.X%
KEY FACTORS:
- [Factor 1]
- [Factor 2]
- [Factor 3]
STOCK STATUS: [CRITICAL / LOW / ADEQUATE / SURPLUS]
DAYS OF STOCK REMAINING: [number] days
CONFIDENCE: [number]%
RECOMMENDATION: [One clear action for the district officer]`;

  return callGemini(prompt, 700);
}

/* ─────────────────────────────────────────────
   FEATURE 3 — Fraud Detection
───────────────────────────────────────────── */
async function detectFraud(shopData) {
  const expectedKg = shopData.beneficiaries * shopData.avgFamilySize * shopData.entitlement;
  const diff = shopData.actualKg - expectedKg;
  const diffPct = ((diff / expectedKg) * 100).toFixed(1);

  const prompt = `You are a fraud detection expert for India's PDS ration system. Analyze this ration shop's distribution data for irregularities.

Shop ID: ${shopData.shopId}
Location: ${shopData.location}
Registered Families: ${shopData.beneficiaries}
Average Family Size in Area: ${shopData.avgFamilySize} members
Monthly Entitlement per Person: ${shopData.entitlement} kg
Expected Distribution: ${expectedKg.toFixed(0)} kg
Actual Distribution Reported: ${shopData.actualKg} kg
Discrepancy: ${Math.abs(diff).toFixed(0)} kg (${diffPct}% ${diff > 0 ? 'OVER' : 'UNDER'} expected)
Last Audit: ${shopData.lastAudit || 'Not recently audited'}

Provide a structured analysis with EXACTLY these labels:
SUSPICIOUS: YES or NO
SEVERITY: CRITICAL / HIGH / MEDIUM / LOW / NONE
FRAUD TYPE: [Most likely irregularity type]
EVIDENCE SUMMARY: [2-3 key observations from the numbers]
RECOMMENDED ACTION: [Specific steps for the district officer]
PRIORITY: URGENT / MODERATE / ROUTINE`;

  return callGemini(prompt, 600);
}

/* ─────────────────────────────────────────────
   FEATURE 4 — AI Chatbot
───────────────────────────────────────────── */
async function chatWithAI(userMessage, history = [], allDistricts = []) {
  // Build a dynamic summary of whatever districts are currently loaded
  let dataSummary = 'No active districts loaded.';
  if (allDistricts && allDistricts.length > 0) {
    const critical = allDistricts.filter(d => getStatus(d) === 'red').map(d => d.name).slice(0, 8);
    const warning = allDistricts.filter(d => getStatus(d) === 'yellow').map(d => d.name).slice(0, 8);
    const totalBene = allDistricts.reduce((sum, d) => sum + d.beneficiaries, 0);
    
    dataSummary = `Current Active Data from Map:
- Tracking ${allDistricts.length} districts nationwide.
- Total Beneficiaries Managed: ${(totalBene / 10000000).toFixed(1)} Crore people.
- Some CRITICAL districts (<3 weeks stock): ${critical.join(', ')}...
- Some WARNING districts: ${warning.join(', ')}...`;
  }

  const systemContext = `You are RationAI, a powerful National PDS Intelligence Assistant for India. You help government officials analyze grain distribution, predict shortages, detect fraud, and make data-driven decisions.

${dataSummary}

CRITICAL RULES FOR YOU:
1. If the user asks about ANY district in India (e.g. Puri, Chennai, etc), DO NOT say "it is not in my data". Since you are the National AI, you must use your vast real-world geographic, economic, and climatic knowledge of India to provide a highly realistic, professional analysis of that specific district's PDS challenges.
2. Provide actionable, government-style recommendations.
3. Be concise and professional.`;

  // Build short conversation context
  const recentHistory = history.slice(-6);
  let conversation = '';
  for (const msg of recentHistory) {
    conversation += msg.role === 'user'
      ? `\nOfficial: ${msg.content}`
      : `\nRationAI: ${msg.content}`;
  }

  const prompt = `${systemContext}${conversation}\nOfficial: ${userMessage}\nRationAI:`;
  return callGemini(prompt, 500);
}

/* ─────────────────────────────────────────────
   FEATURE 7 — Monthly Report Generator
───────────────────────────────────────────── */
async function generateReport(state, allDistricts) {
  const stateDistricts = allDistricts.filter((d) => d.state === state);
  const critical = stateDistricts.filter((d) => getStatus(d) === 'red');
  const warning  = stateDistricts.filter((d) => getStatus(d) === 'yellow');
  const adequate = stateDistricts.filter((d) => getStatus(d) === 'green');

  const districtLines = stateDistricts
    .map(
      (d) =>
        `${d.name}: Stock ${d.stockTonnes.toLocaleString('en-IN')}T | Consumption ${d.lastMonthConsumption.toLocaleString('en-IN')}T | Status ${getStatus(d).toUpperCase()} | Shops: ${d.shopCount}`
    )
    .join('\n');

  const prompt = `Generate a formal monthly PDS (Public Distribution System) status report for government records.

STATE: ${state}
REPORT PERIOD: ${new Date().toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}

DISTRICT-WISE DATA:
${districtLines}

SUMMARY: Total ${stateDistricts.length} districts | Critical: ${critical.length} | Warning: ${warning.length} | Adequate: ${adequate.length}

Write a formal government report with these sections:
1. EXECUTIVE SUMMARY
2. CRITICAL DISTRICTS REQUIRING IMMEDIATE ACTION
3. DISTRICT-WISE STATUS ANALYSIS
4. RESOURCE ALLOCATION RECOMMENDATIONS
5. FRAUD RISK ASSESSMENT
6. NEXT MONTH OUTLOOK

Use formal government language. Include specific numbers. Provide actionable recommendations. Format with clear section headers.`;

  return callGemini(prompt, 1000);
}

/* ─────────────────────────────────────────────
   Helpers
───────────────────────────────────────────── */
function getStatus(district) {
  const ratio = district.stockTonnes / district.lastMonthConsumption;
  if (ratio >= 1.2) return 'green';
  if (ratio >= 0.8) return 'yellow';
  return 'red';
}

function getDaysOfStock(district) {
  return Math.round((district.stockTonnes / district.lastMonthConsumption) * 30);
}

// Export to global scope
window.Gemini = { predictDemand, detectFraud, chatWithAI, generateReport, getStatus, getDaysOfStock };
