# 🌾 RationAI — AI-Powered PDS Dashboard
### Google Solution Challenge 2026

> An intelligent dashboard that fixes India's Public Distribution System using Hugging Face AI + Google Maps.

---

## 🚀 Quick Start (5 minutes)

### Step 1 — Get Your API Keys

#### A) Hugging Face Token (Free)
1. Go to → https://huggingface.co/settings/tokens
2. Click **"New token"** → Name it `rationai` → Select **"Read"** role
3. Copy the token (starts with `hf_...`)

#### B) Google Maps API Key (Free tier)
1. Go to → https://console.cloud.google.com
2. Create a new project → Enable **"Maps JavaScript API"**
3. Go to **Credentials** → Create API Key
4. Copy the key

---

### Step 2 — Add Your Keys to `app.js`

Open `app.js` and replace the placeholders at the very top:

```js
window.RATIONAI_CONFIG = {
  HF_TOKEN: 'hf_xxxxxxxxxxxxxxxxxxxx',        // ← your HF token
  MAPS_API_KEY: 'AIzaSyxxxxxxxxxxxxxxxxxx',   // ← your Maps key
};
```

---

### Step 3 — Run the App

**Option A — Simple (just open the file):**
```
Double-click index.html → opens in your browser
```
> ⚠️ Some browsers block `fetch()` for local files. Use Option B if the district list doesn't load.

**Option B — Local server (recommended):**
```bash
# If you have Python installed:
python -m http.server 8000
# Then open: http://localhost:8000

# Or with Node.js:
npx serve .
# Then open: http://localhost:3000
```

---

## 🎯 Features

| Feature | How to Use |
|---|---|
| 🗺️ **District Heatmap** | Dashboard tab — colored markers show each district's stock status |
| 📊 **Demand Forecast** | Forecast tab → Select district → Run AI Forecast |
| 🚨 **Fraud Detector** | Fraud tab → Load an example or enter shop data → Analyze |
| 💬 **AI Chatbot** | Chat tab — ask anything about India's PDS system |
| 📦 **Stock Tracker** | Dashboard sidebar — FCI godown levels with progress bars |
| 📄 **Report Generator** | Reports tab → Select state → Generate Report |

---

## 🤖 AI Model Used

- **Model:** `mistralai/Mistral-7B-Instruct-v0.3`
- **Provider:** Hugging Face Inference API (free tier)
- **Note:** First call may take 20-30 seconds (model warm-up). Subsequent calls are faster.

---

## 📁 Project Structure

```
RationAI/
├── index.html          ← Main dashboard
├── style.css           ← Dark premium UI styles
├── app.js              ← Application logic + Map
├── modules/
│   └── hf.js           ← Hugging Face AI module
└── data/
    ├── districts.json  ← 15 sample districts (real data)
    └── godowns.json    ← 5 FCI godown locations
```

---

## 🏆 SDG Alignment

| SDG | Connection |
|---|---|
| SDG 1 — No Poverty | Ensures poor families receive their legal entitlement |
| SDG 2 — Zero Hunger | Prevents shortage + cuts wastage from over-allocation |
| SDG 10 — Reduced Inequalities | Equal access across rural AND urban districts |
| SDG 16 — Strong Institutions | AI-powered fraud detection reduces PDS corruption |

---

## 🗺️ District Coverage

| State | Districts | Critical |
|---|---|---|
| Rajasthan | Barmer, Jaisalmer, Bikaner, Jodhpur | Barmer 🔴, Jaisalmer 🔴, Bikaner 🔴 |
| Uttar Pradesh | Gorakhpur, Varanasi, Lucknow, Agra | Gorakhpur 🔴 |
| Bihar | Muzaffarpur, Patna, Gaya | Muzaffarpur 🔴 |
| Odisha | Kalahandi, Bhubaneswar | Kalahandi 🔴 |
| Madhya Pradesh | Rewa, Bhopal | — |

---

*Built for Google Solution Challenge 2026 | Powered by Hugging Face + Google Maps*
