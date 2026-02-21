const mongoose = require('mongoose');

const eligibilityResultSchema = new mongoose.Schema(
  {
    sessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ClaimSession',
      required: [true, 'Session ID is required'],
    },
    policyId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Policy',
      required: [true, 'Policy ID is required'],
    },
    eligible: {
      type: Boolean,
      required: [true, 'Eligibility status is required'],
    },
    criteria: [
      {
        rule: { type: String, required: true },
        passed: { type: Boolean, required: true },
        details: { type: String, default: '' },
      },
    ],
    notes: {
      type: String,
      default: '',
      trim: true,
    },
    evaluatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('EligibilityResult', eligibilityResultSchema);
