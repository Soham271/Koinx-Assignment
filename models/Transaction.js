import mongoose from 'mongoose';

const transactionSchema = new mongoose.Schema(
  {
    runId: {
      type: String,
      required: true,
      index: true,
    },
    source: {
      type: String,
      enum: ['USER', 'EXCHANGE'],
      required: true,
    },
    transaction_id: {
      type: String,
    },
    timestamp: {
      type: Date,
    },
    type: {
      type: String,
    },
    asset: {
      type: String,
    },
    quantity: {
      type: Number,
    },
    price_usd: {
      type: Number,
    },
    fee: {
      type: Number,
    },
    note: {
      type: String,
    },
    isValid: {
      type: Boolean,
      default: true,
    },
    errorReason: {
      type: String,
    },
  },
  { timestamps: true }
);

transactionSchema.index({ runId: 1, source: 1 });

const Transaction = mongoose.model('Transaction', transactionSchema);

export default Transaction;
