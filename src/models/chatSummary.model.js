import mongoose from "mongoose";

const chatSummarySchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
      index: true,
    },

    summary: {
      type: String,
      default: "",
    },

    messageCount: {
      type: Number,
      default: 0,
    },

    updatedAt: {
      type: Date,
      default: Date.now,
    },
  },
  {
    timestamps: true,
  }
);

export default mongoose.model(
  "ChatSummary",
  chatSummarySchema
);