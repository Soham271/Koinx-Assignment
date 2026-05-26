import Transaction from '../models/Transaction.js';
import ReportRecord from '../models/ReportRecord.js';
import ReconciliationRun, { RUN_STATUS } from '../models/ReconciliationRun.js';

const isTypeMatch = (userType, exchangeType) => {
  if (userType === 'TRANSFER_OUT' && exchangeType === 'TRANSFER_IN') return true;
  if (userType === 'TRANSFER_IN' && exchangeType === 'TRANSFER_OUT') return true;
  return userType === exchangeType;
};

const isWithinTolerance = (val1, val2, tolerance) => {
  return Math.abs(val1 - val2) <= tolerance;
};

const isQuantityWithinTolerance = (qty1, qty2, tolerancePct) => {
  const maxQty = Math.max(qty1, qty2);
  if (maxQty === 0) return qty1 === qty2; // Avoid division by zero
  const diffPct = Math.abs(qty1 - qty2) / maxQty;
  return diffPct <= (tolerancePct / 100);
};

export const runMatchingEngine = async (runId) => {
  // Fetch configurations
  const run = await ReconciliationRun.findOne({ runId });
  if (!run) throw new Error(`Reconciliation run ${runId} not found`);

  const { timestampToleranceSeconds, quantityTolerancePct } = run.configUsed;
  const timestampToleranceMs = timestampToleranceSeconds * 1000;

  // Fetch valid transactions
  const userTxs = await Transaction.find({ runId, source: 'USER', isValid: true }).lean();
  const exchangeTxs = await Transaction.find({ runId, source: 'EXCHANGE', isValid: true }).lean();

  const reportRecords = [];
  const matchedExchangeIds = new Set(); // Track paired exchange transactions

  for (const userTx of userTxs) {
    let bestMatch = null;
    let conflictMatch = null;
    let matchReason = '';

    for (const exchangeTx of exchangeTxs) {
      // Skip if already paired
      if (matchedExchangeIds.has(exchangeTx._id.toString())) continue;

      // 1. Exact Transaction ID Match (Strongest Conflict check)
      if (userTx.transaction_id && exchangeTx.transaction_id && userTx.transaction_id === exchangeTx.transaction_id) {
        conflictMatch = exchangeTx;
        matchReason = 'Transaction ID matched exactly, but properties differed.';
        // We could break here if we assume transaction_id is perfectly unique, 
        // but we'll check if it's a perfect match first.
      }

      // Check Criteria
      const assetMatch = userTx.asset === exchangeTx.asset;
      const typeMatch = isTypeMatch(userTx.type, exchangeTx.type);
      
      if (!assetMatch || !typeMatch) continue;

      // Check Tolerances
      // Handle cases where timestamp might be missing despite isValid=true (if that happens, fail tolerance check)
      const hasTimestamps = userTx.timestamp && exchangeTx.timestamp;
      const timeTolerancePassed = hasTimestamps && isWithinTolerance(
        new Date(userTx.timestamp).getTime(),
        new Date(exchangeTx.timestamp).getTime(),
        timestampToleranceMs
      );

      const hasQuantities = userTx.quantity != null && exchangeTx.quantity != null;
      const qtyTolerancePassed = hasQuantities && isQuantityWithinTolerance(
        userTx.quantity,
        exchangeTx.quantity,
        quantityTolerancePct
      );

      if (timeTolerancePassed && qtyTolerancePassed) {
        bestMatch = exchangeTx;
        matchReason = ''; // Perfect match
        break; // Found a match, stop looking for this userTx
      } else if (timeTolerancePassed && !qtyTolerancePassed) {
        conflictMatch = exchangeTx;
        matchReason = 'Asset, Type, and Timestamp matched, but Quantity was outside tolerance.';
      } else if (!timeTolerancePassed && qtyTolerancePassed) {
        conflictMatch = exchangeTx;
        matchReason = 'Asset, Type, and Quantity matched, but Timestamp was outside tolerance.';
      }
    }

    if (bestMatch) {
      reportRecords.push({
        runId,
        category: 'Matched',
        reason: matchReason,
        userTx: userTx._id,
        exchangeTx: bestMatch._id,
      });
      matchedExchangeIds.add(bestMatch._id.toString());
    } else if (conflictMatch) {
      reportRecords.push({
        runId,
        category: 'Conflicting',
        reason: matchReason,
        userTx: userTx._id,
        exchangeTx: conflictMatch._id,
      });
      matchedExchangeIds.add(conflictMatch._id.toString());
    } else {
      reportRecords.push({
        runId,
        category: 'Unmatched_User',
        reason: 'No matching or conflicting exchange transaction found.',
        userTx: userTx._id,
        exchangeTx: null,
      });
    }
  }

  // Handle Unmatched Exchange Transactions
  for (const exchangeTx of exchangeTxs) {
    if (!matchedExchangeIds.has(exchangeTx._id.toString())) {
      reportRecords.push({
        runId,
        category: 'Unmatched_Exchange',
        reason: 'No matching user transaction found.',
        userTx: null,
        exchangeTx: exchangeTx._id,
      });
    }
  }

  // Save all reports
  if (reportRecords.length > 0) {
    await ReportRecord.insertMany(reportRecords);
  }

  // Update Run Status
  run.status = RUN_STATUS.COMPLETED;
  await run.save();

  return reportRecords.length;
};
