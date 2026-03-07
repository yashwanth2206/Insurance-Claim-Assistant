const mongoose = require('mongoose');

const claimSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'User ID is required'],
    },
    policyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Policy',
      required: [true, 'Policy ID is required'],
    },
    status: {
      type: String,
      enum: ['active', 'pending', 'resolved', 'closed'],
      default: 'active',
    },
    collectedInputs: {
      type: Map,
      of: String,
      default: new Map(),
    },
    ruleEvaluation: {
      status: {
        type: String,
        enum: ['Eligible', 'Not Eligible', 'Needs Review', 'Insufficient Data', ''],
        default: '',
      },
      reasons: [{ type: String }],
      satisfiedCriteria: [{ type: String }],
      warnings: [{ type: String }],
      missingInputs: [{ type: String }],
      confidenceScore: { type: Number, default: 0, min: 0, max: 1 },
    },
    conversationStage: {
      type: String,
      enum: ['gathering_info', 'evaluating', 'completed'],
      default: 'gathering_info',
    },
    startedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('ClaimSession', claimSessionSchema);
