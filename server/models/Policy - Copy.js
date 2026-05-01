const mongoose = require('mongoose');

const policySchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: [true, 'User ID is required'],
    },
    fileName: {
      type: String,
      required: [true, 'File name is required'],
      trim: true,
    },
    documentName: {
      type: String,
      trim: true,
    },
    extractedText: {
      type: String,
      default: '',
    },
    fileUrl: {
      type: String,
      required: [true, 'File URL is required'],
    },
    fileType: {
      type: String,
      enum: ['pdf', 'docx', 'txt', 'png', 'jpg'],
      required: [true, 'File type is required'],
    },
    metadata: {
      policyNumber: { type: String, default: '' },
      provider: { type: String, default: '' },
      coverageType: { type: String, default: '' },
      effectiveDate: { type: Date },
      expirationDate: { type: Date },
    },
    structuredMetadata: {
      insuranceType: {
        type: String,
        enum: ['health', 'mobile', 'life', 'vehicle', 'other', ''],
        default: '',
      },
      coverageItems: [{ type: String }],
      exclusions: [{ type: String }],
      coverageLimit: { type: Number, default: 0 },
      waitingPeriodDays: { type: Number, default: 0 },
      claimDeadlineDays: { type: Number, default: 30 },
    },
    uploadedAt: {
      type: Date,
      default: Date.now,
    },
    isIndexed: {
      type: Boolean,
      default: false,
    },
    chunkCount: {
      type: Number,
      default: 0,
    },
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Policy', policySchema);
