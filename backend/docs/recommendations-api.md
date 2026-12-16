# Saitronics `/api/recommendations` API Specification

Both `/api/recommendations` and `/api/v1/recommendations` are mounted identically.

---

## 1. `GET /api/recommendations/config`
Returns the active wizard steps, option values, labels, and `maxResults` configured by the Admin portal.

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "questions": [
      {
        "id": "q-budget",
        "stepKey": "budget",
        "title": "What is your comfortable budget?",
        "subtitle": "We prioritize factory-sealed in-stock devices matching your price bracket.",
        "isActive": true,
        "order": 1,
        "options": [
          {
            "value": "under-50k",
            "label": "Under ₹50,000",
            "description": "High-value smartphones, wearables, and studio audio",
            "minBudget": 0,
            "maxBudget": 50000
          }
        ]
      }
    ],
    "maxResults": 4
  }
}
```

---

## 2. `POST /api/recommendations` (and `GET /api/recommendations`)
Recommends **published, in-stock devices only** (`status = 'published'`, `inStock = true`, `stockCount > 0`) with human-readable reasons and score breakdown.

### Request Body (`POST`) or Query Params (`GET`)
> Note: `POST /api/recommendations` requires a valid `X-CSRF-Token` cookie/header pair (standard storefront CSRF middleware). `GET /api/recommendations` works directly without CSRF.

| Field | Type | Default | Description |
|---|---|---|---|
| `budgetPreset` | string | optional | Preset key from `/recommendations/config` (e.g. `under-50k`, `50k-90k`, `90k-140k`, `140k-plus`, `any`) |
| `budgetMin` | number | optional | Custom INR minimum budget (`0`–`1000000`) |
| `budgetMax` | number | optional | Custom INR maximum budget (`0`–`1000000`) |
| `category` | string | optional | Optional category slug filter (e.g. `smartphones`, or omit / `all`) |
| `useCase` | enum | `everyday` | `photography \| gaming \| business \| everyday \| audio` |
| `camera` | enum | `balanced` | `casual \| balanced \| pro` |
| `gaming` | enum | `moderate` | `light \| moderate \| heavy` |
| `battery` | enum | `all-day` | `standard \| all-day \| endurance` |
| `limit` | integer | config `maxResults` (`4`) | Max devices returned (`1`–`8`) |

### Response (`200 OK`)
```json
{
  "success": true,
  "data": {
    "engine": "rule-based",
    "mlConfigured": false,
    "fallbackUsed": false,
    "totalInStockEvaluated": 18,
    "appliedBudgetRange": { "min": 50000, "max": 90000 },
    "recommendations": [
      {
        "product": { "id": "...", "name": "...", "slug": "...", "price": 79999, "stockCount": 6 },
        "matchScore": 91,
        "effectivePrice": 79999,
        "availableStock": 6,
        "reasons": [
          "Fits cleanly inside your ₹50,000–₹90,000 budget at ₹79,999",
          "Flagship telephoto/aperture camera system tuned for photography & reels",
          "Ready to ship or pick up now (6 units in stock)"
        ],
        "scoreBreakdown": {
          "budgetFit": 100,
          "useCaseFit": 90,
          "camera": 90,
          "gaming": 80,
          "battery": 75,
          "ratingBonus": 96
        }
      }
    ]
  }
}
```

### External ML Service Contract (`ML_SERVICE_URL`)
When `ML_SERVICE_URL` is configured in `.env`, the backend sends a `POST` request with `AbortSignal.timeout(mlTimeoutMs)` (default `2500ms`) and `Authorization: Bearer <ML_SERVICE_API_KEY>` / `X-API-Key` headers:
- **Payload**: `{ preferences, budgetRange, weights, candidates }` (only verified in-stock candidates).
- **Expected response**: `{ "recommendations": [{ "productId": "<id>", "score": 94, "reasons": ["..."] }] }`.
- **Safety & Fallback**: Out-of-stock or unknown IDs returned by the ML service are filtered out server-side. On network error, non-2xx status, timeout, or empty valid matches, the endpoint automatically falls back to rule-based scoring with `engine: "rule-based"`, `fallbackUsed: true`, and `fallbackReason`.

---

## 3. Admin Controls (`/api/v1/admin/recommendations/...`)
- `GET /api/v1/admin/recommendations/config` (`owner`, `manager`, `order_staff`)
- `PATCH /api/v1/admin/recommendations/config` (`owner`, `manager`) — updates scoring `weights`, `questions`, `maxResults`, and `mlTimeoutMs`.
- `POST /api/v1/admin/recommendations/reset` (`owner`, `manager`) — restores default weights & questions.
