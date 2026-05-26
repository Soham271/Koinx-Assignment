import { processCsvAndSave } from '../services/ingestionService.js';
import { runMatchingEngine } from '../services/matchingService.js';
import ReconciliationRun, { RUN_STATUS } from '../models/ReconciliationRun.js';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';

export const uploadTransactions = async (req, res) => {
  let runId = null;
  let userFilePath = null;
  let exchangeFilePath = null;

  try {
    if (!req.files || !req.files.userTransactions || !req.files.exchangeTransactions) {
      return res.status(400).json({ error: 'Both userTransactions and exchangeTransactions CSV files are required.' });
    }

    runId = uuidv4();

    const run = new ReconciliationRun({
      runId,
      status: RUN_STATUS.IN_PROGRESS,
      configUsed: {
        timestampToleranceSeconds: req.body.timestampToleranceSeconds ? Number(req.body.timestampToleranceSeconds) : Number(process.env.TIMESTAMP_TOLERANCE_SECONDS || 300),
        quantityTolerancePct: req.body.quantityTolerancePct ? Number(req.body.quantityTolerancePct) : Number(process.env.QUANTITY_TOLERANCE_PCT || 0.01),
      }
    });
    await run.save();

    userFilePath = req.files.userTransactions[0].path;
    exchangeFilePath = req.files.exchangeTransactions[0].path;

    // Ingest both CSV files
    await Promise.all([
      processCsvAndSave(userFilePath, 'USER', runId),
      processCsvAndSave(exchangeFilePath, 'EXCHANGE', runId)
    ]);

    // Run the matching engine
    await runMatchingEngine(runId);

    res.status(200).json({
      runId,
      status: 'completed',
    });

  } catch (error) {
    console.error('Error in ingestion/reconciliation run:', error);
    if (runId) {
      try {
        await ReconciliationRun.updateOne({ runId }, { status: RUN_STATUS.FAILED });
      } catch (dbErr) {
        console.error('Failed to update run status to FAILED:', dbErr);
      }
    }
    res.status(500).json({ error: 'Internal server error during ingestion and reconciliation' });
  } finally {
    // Robust file cleanup
    if (userFilePath && fs.existsSync(userFilePath)) {
      try {
        fs.unlinkSync(userFilePath);
      } catch (err) {
        console.error(`Failed to delete temporary user transactions file: ${userFilePath}`, err);
      }
    }
    if (exchangeFilePath && fs.existsSync(exchangeFilePath)) {
      try {
        fs.unlinkSync(exchangeFilePath);
      } catch (err) {
        console.error(`Failed to delete temporary exchange transactions file: ${exchangeFilePath}`, err);
      }
    }
  }
};
