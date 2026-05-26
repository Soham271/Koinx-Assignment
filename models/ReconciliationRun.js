import mongoose from 'mongoose';

export const RUN_STATUS = {
  PENDING: 'Pending',
  IN_PROGRESS: 'In Progress',
  COMPLETED: 'Completed',
  FAILED: 'Failed'
};

const reconciliationRunSchema = new mongoose.Schema(
  {
    runId: {
      type: String,
      required: true,
      unique: true,
    },
    status: {
      type: String,
      enum: Object.values(RUN_STATUS),
      default: RUN_STATUS.PENDING,
    },
    configUsed: {
      type: Object,
    },
  },
  { timestamps: true }
);

const ReconciliationRun = mongoose.model('ReconciliationRun', reconciliationRunSchema);

export default ReconciliationRun;
