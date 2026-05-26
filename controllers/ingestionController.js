import { processCsvAndSave } from '../services/ingestionService.js';
import { runMatchingEngine } from '../services/matchingService.js';
import ReconciliationRun, { RUN_STATUS } from '../models/ReconciliationRun.js';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';

export const uploadTransactions = async (req, res) => {
  try {
    if (!req.files || !req.files.userTransactions || !req.files.exchangeTransactions) {
      return res.status(400).json({ error: 'Both userTransactions and exchangeTransactions CSV files are required.' });
    }

    const runId = uuidv4();

    const run = new ReconciliationRun({
      runId,
      status: RUN_STATUS.IN_PROGRESS,
      configUsed: {
        timestampToleranceSeconds: req.body.timestampToleranceSeconds ? Number(req.body.timestampToleranceSeconds) : (process.env.TIMESTAMP_TOLERANCE_SECONDS || 300),
        quantityTolerancePct: req.body.quantityTolerancePct ? Number(req.body.quantityTolerancePct) : (process.env.QUANTITY_TOLERANCE_PCT || 0.01),
      }
    });
    await run.save();

    const userFilePath = req.files.userTransactions[0].path;
    const exchangeFilePath = req.files.exchangeTransactions[0].path;

    const [userCount, exchangeCount] = await Promise.all([
      processCsvAndSave(userFilePath, 'USER', runId),
      processCsvAndSave(exchangeFilePath, 'EXCHANGE', runId)
    ]);

    fs.unlinkSync(userFilePath);
    fs.unlinkSync(exchangeFilePath);

    const reportCount = await runMatchingEngine(runId);

    res.status(200).json({
      runId,
      status: 'completed',
    });

  } catch (error) {
    console.error('Error in ingestion:', error);
    res.status(500).json({ error: 'Internal server error during ingestion' });
  }
};
