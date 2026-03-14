import express from 'express';
import { QueueOptimizer } from '@sh66n/telemedicine-queue-optimizer';

const app = express();
app.use(express.json());

// ── default config ────────────────────────────────────────────────────────────

const DEFAULT_CONFIG = {
  severityWeight: 0.6,
  waitTimeWeight: 0.2,
  fairnessWeight: 0.2,
  maxWaitTimeForHighPriority: 20,
  maxWaitTimeForMediumPriority: 40,
  maxWaitTimeForLowPriority: 60,
};

// Singleton optimizer — holds live config across PATCH /config calls
let sharedOptimizer = new QueueOptimizer(DEFAULT_CONFIG);

// ── helpers ───────────────────────────────────────────────────────────────────

/**
 * Returns an optimizer to use for a request.
 * If the request body includes a `config`, create a one-off optimizer with that config.
 * Otherwise use the shared singleton (which may have been updated via PATCH /config).
 */
function getOptimizer(body) {
  if (body.config) return new QueueOptimizer({ ...sharedOptimizer.getConfig(), ...body.config });
  return sharedOptimizer;
}

function errorResponse(res, status, message, details = null) {
  return res.status(status).json({ error: message, ...(details && { details }) });
}

// ── routes ────────────────────────────────────────────────────────────────────

/**
 * GET /health
 */
app.get('/health', (_req, res) => {
  res.json({ status: 'ok', package: '@sh66n/telemedicine-queue-optimizer' });
});

/**
 * GET /config
 * Returns the current shared optimizer config.
 */
app.get('/config', (_req, res) => {
  res.json(sharedOptimizer.getConfig());
});

/**
 * PATCH /config
 * Updates the shared optimizer config (persists across requests).
 *
 * Body: Partial<QueueOptimizationConfig>
 * Returns: updated config
 */
app.patch('/config', (req, res) => {
  try {
    sharedOptimizer.setConfig(req.body);
    res.json(sharedOptimizer.getConfig());
  } catch (err) {
    errorResponse(res, 500, err.message);
  }
});

/**
 * POST /optimize
 * Returns patients reordered by priority score.
 *
 * Body: { patients: Patient[], config?: Partial<QueueOptimizationConfig> }
 * Returns: { optimizedQueue: Patient[] }
 */
app.post('/optimize', (req, res) => {
  const { patients } = req.body;
  if (!Array.isArray(patients)) return errorResponse(res, 400, '`patients` array is required');

  try {
    const result = getOptimizer(req.body).optimize(patients);
    res.json({ optimizedQueue: result });
  } catch (err) {
    errorResponse(res, 500, err.message);
  }
});

/**
 * POST /queue-order
 * Returns the optimized queue with estimated start/end/wait times per patient.
 *
 * Body: { patients: Patient[], startTime?: ISO string, config?: Partial<QueueOptimizationConfig> }
 * Returns: { queueOrder: QueueOrder[] }
 */
app.post('/queue-order', (req, res) => {
  const { patients, startTime } = req.body;
  if (!Array.isArray(patients)) return errorResponse(res, 400, '`patients` array is required');

  try {
    const start = startTime ? new Date(startTime) : new Date();
    const optimizer = getOptimizer(req.body);
    const optimized = optimizer.optimize(patients);
    const result = optimizer.generateQueueOrder(optimized, start);
    res.json({ queueOrder: result });
  } catch (err) {
    errorResponse(res, 500, err.message);
  }
});

/**
 * POST /compare
 * Side-by-side FIFO baseline vs optimized — includes queue orders and metrics for both.
 *
 * Body: { patients: Patient[], startTime?: ISO string, config?: Partial<QueueOptimizationConfig> }
 * Returns: {
 *   baseline: { queue: QueueOrder[], metrics: Metrics },
 *   optimized: { queue: QueueOrder[], metrics: Metrics },
 *   improvements: { waitTimeReduction: number, fairnessImprovement: number }
 * }
 */
app.post('/compare', (req, res) => {
  const { patients, startTime } = req.body;
  if (!Array.isArray(patients)) return errorResponse(res, 400, '`patients` array is required');

  try {
    const start = startTime ? new Date(startTime) : new Date();
    const result = getOptimizer(req.body).compareQueues(patients, start);
    res.json(result);
  } catch (err) {
    errorResponse(res, 500, err.message);
  }
});

/**
 * POST /scores
 * Per-patient priority score breakdowns — useful for understanding rank decisions.
 *
 * Body: { patients: Patient[], config?: Partial<QueueOptimizationConfig> }
 * Returns: { scores: Array<{ patientId, score, explanation }> }
 */
app.post('/scores', (req, res) => {
  const { patients } = req.body;
  if (!Array.isArray(patients)) return errorResponse(res, 400, '`patients` array is required');

  try {
    const result = getOptimizer(req.body).getScores(patients);
    res.json({ scores: result });
  } catch (err) {
    errorResponse(res, 500, err.message);
  }
});

/**
 * POST /validate
 * Validates both the config and the patient list.
 *
 * Body: { patients: Patient[], config?: Partial<QueueOptimizationConfig> }
 * Returns: { valid: boolean, errors: string[] }
 */
app.post('/validate', (req, res) => {
  const { patients } = req.body;
  if (!Array.isArray(patients)) return errorResponse(res, 400, '`patients` array is required');

  try {
    const result = getOptimizer(req.body).validate(patients);
    res.json(result);
  } catch (err) {
    errorResponse(res, 500, err.message);
  }
});

// ── start ─────────────────────────────────────────────────────────────────────

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Telemedicine Queue API running on port ${PORT}`));