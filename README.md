# Telemedicine Queue API

REST API server wrapping [`@sh66n/telemedicine-queue-optimizer`](https://www.npmjs.com/package/@sh66n/telemedicine-queue-optimizer) — usable from any language or platform.

## Setup

```bash
npm install
npm start        # production
npm run dev      # watch mode
```

Runs on `http://localhost:3000` by default. Override with `PORT=8080 npm start`.

---

## Patient object

All endpoints accept patients in this shape:

```json
{
  "id": "P001",
  "arrivalTime": "2025-03-14T10:00:00.000Z",
  "severity": "high",
  "waitTime": 45,
  "estimatedDuration": 15
}
```

| Field               | Type                         | Required |
|---------------------|------------------------------|----------|
| `id`                | string                       | ✅       |
| `arrivalTime`       | ISO 8601 string              | ✅       |
| `severity`          | `"low"` `"medium"` `"high"`  | ✅       |
| `waitTime`          | number (minutes)             | optional |
| `estimatedDuration` | number (minutes)             | optional |

---

## Config object (optional on all endpoints)

```json
{
  "config": {
    "severityWeight": 0.6,
    "waitTimeWeight": 0.2,
    "fairnessWeight": 0.2,
    "maxWaitTimeForHighPriority": 20,
    "maxWaitTimeForMediumPriority": 40,
    "maxWaitTimeForLowPriority": 60
  }
}
```

Omit `config` entirely to use defaults.

---

## Endpoints

### `GET /health`
```json
{ "status": "ok", "package": "@sh66n/telemedicine-queue-optimizer" }
```

---

### `POST /optimize`
Returns patients sorted by priority score.

**Request**
```json
{
  "patients": [...],
  "config": { ... }
}
```

**Response**
```json
{
  "optimizedQueue": [ /* Patient[] sorted by priority */ ]
}
```

---

### `POST /queue-order`
Returns ordered queue with estimated start/end times per patient.

**Request**
```json
{
  "patients": [...],
  "startTime": "2025-03-14T09:00:00.000Z",
  "config": { ... }
}
```

**Response**
```json
{
  "queueOrder": [
    {
      "position": 1,
      "patient": { ... },
      "estimatedStartTime": "2025-03-14T09:00:00.000Z",
      "estimatedEndTime": "2025-03-14T09:15:00.000Z",
      "estimatedWaitTime": 0
    }
  ]
}
```

---

### `POST /compare`
Side-by-side comparison of FIFO baseline vs optimized ordering.

**Request**
```json
{ "patients": [...], "config": { ... } }
```

**Response**
```json
{
  "baseline": [ /* QueueOrder[] */ ],
  "optimized": [ /* QueueOrder[] */ ]
}
```

---

### `POST /simulate`
Full simulation with performance metrics and improvement deltas.

**Request**
```json
{ "patients": [...], "config": { ... } }
```

**Response**
```json
{
  "baselineMetrics": {
    "averageWaitTime": 42,
    "maxWaitTime": 90,
    "minWaitTime": 10,
    "fairnessScore": 0.65,
    "doctorUtilization": 0.78,
    "throughput": 12
  },
  "optimizedMetrics": { ... },
  "improvements": { ... }
}
```

---

### `POST /debug-scores`
Per-patient priority score breakdowns — useful for understanding why a patient was ranked where they were.

**Request**
```json
{ "patients": [...], "config": { ... } }
```

**Response**
```json
{
  "scores": [
    {
      "patient": { ... },
      "explanation": "High severity (150) + wait boost + fairness adjustment = 187.5"
    }
  ]
}
```

---

### `POST /validate-config`
Validates a config object before using it.

**Request**
```json
{
  "severityWeight": 0.5,
  "waitTimeWeight": 0.3,
  "fairnessWeight": 0.2
}
```

**Response**
```json
{ "valid": true }
// or
{ "valid": false, "errors": ["weights must sum to 1.0"] }
```

---

## Example — Python

```python
import requests

patients = [
    {"id": "P001", "arrivalTime": "2025-03-14T09:00:00Z", "severity": "high", "waitTime": 45},
    {"id": "P002", "arrivalTime": "2025-03-14T08:00:00Z", "severity": "low",  "waitTime": 60},
]

res = requests.post("http://localhost:3000/simulate", json={"patients": patients})
print(res.json())
```

## Example — cURL

```bash
curl -X POST http://localhost:3000/optimize \
  -H "Content-Type: application/json" \
  -d '{"patients": [{"id":"P001","arrivalTime":"2025-03-14T09:00:00Z","severity":"high","waitTime":45}]}'
```