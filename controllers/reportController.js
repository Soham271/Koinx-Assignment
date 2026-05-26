import ReportRecord from '../models/ReportRecord.js';
import { format } from 'fast-csv';

export const downloadReport = async (req, res) => {
  const { runId } = req.params;

  try {
    const records = await ReportRecord.find({ runId })
      .populate('userTx')
      .populate('exchangeTx')
      .lean();

    if (!records || records.length === 0) {
      return res.status(404).json({ error: 'No report found for the given runId.' });
    }

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="reconciliation_report_${runId}.csv"`);

    const csvStream = format({ headers: true });
    csvStream.pipe(res);

    for (const record of records) {
      const u = record.userTx || {};
      const e = record.exchangeTx || {};

      csvStream.write({
        Category: record.category,
        Reason: record.reason || '',
        User_Transaction_ID: u.transaction_id || '',
        User_Timestamp: u.timestamp ? new Date(u.timestamp).toISOString() : '',
        User_Type: u.type || '',
        User_Asset: u.asset || '',
        User_Quantity: u.quantity || '',
        User_Price_USD: u.price_usd || '',
        User_Fee: u.fee || '',
        Exchange_Transaction_ID: e.transaction_id || '',
        Exchange_Timestamp: e.timestamp ? new Date(e.timestamp).toISOString() : '',
        Exchange_Type: e.type || '',
        Exchange_Asset: e.asset || '',
        Exchange_Quantity: e.quantity || '',
        Exchange_Price_USD: e.price_usd || '',
        Exchange_Fee: e.fee || '',
      });
    }

    csvStream.end();

  } catch (error) {
    console.error('Error downloading report:', error);
    if (!res.headersSent) {
      res.status(500).json({ error: 'Internal server error while generating report.' });
    }
  }
};

export const getReportSummary = async (req, res) => {
  const { runId } = req.params;

  try {
    const counts = await ReportRecord.aggregate([
      { $match: { runId } },
      { $group: { _id: '$category', count: { $sum: 1 } } }
    ]);

    const summary = {
      matched: 0,
      conflicting: 0,
      unmatchedUser: 0,
      unmatchedExchange: 0
    };

    counts.forEach(c => {
      if (c._id === 'Matched') summary.matched = c.count;
      else if (c._id === 'Conflicting') summary.conflicting = c.count;
      else if (c._id === 'Unmatched_User') summary.unmatchedUser = c.count;
      else if (c._id === 'Unmatched_Exchange') summary.unmatchedExchange = c.count;
    });

    res.status(200).json(summary);
  } catch (error) {
    console.error('Error fetching summary:', error);
    res.status(500).json({ error: 'Internal server error while fetching summary.' });
  }
};

export const getUnmatchedRecords = async (req, res) => {
  const { runId } = req.params;

  try {
    const records = await ReportRecord.find({
      runId,
      category: { $in: ['Unmatched_User', 'Unmatched_Exchange'] }
    })
      .populate('userTx')
      .populate('exchangeTx')
      .lean();

    const formattedRecords = records.map(record => ({
      category: record.category,
      reason: record.reason,
      userTransaction: record.userTx || null,
      exchangeTransaction: record.exchangeTx || null,
    }));

    res.status(200).json(formattedRecords);
  } catch (error) {
    console.error('Error fetching unmatched records:', error);
    res.status(500).json({ error: 'Internal server error while fetching unmatched records.' });
  }
};
