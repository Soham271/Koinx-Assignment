import mongoose from 'mongoose';

const reportRecordSchema = new mongoose.Schema(
  {
    runId: {
      type: String,
      required: true,
      index: true,
    },
    category: {
      type: String,
      enum: ['Matched', 'Conflicting', 'Unmatched_User', 'Unmatched_Exchange'],
      required: true,
    },
    reason: {
      type: String,
    },
    userTx: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
    },
    exchangeTx: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Transaction',
    },
  },
  { timestamps: true }
);

const ReportRecord = mongoose.model('ReportRecord', reportRecordSchema);

export default ReportRecord;
