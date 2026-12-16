import mongoose from "mongoose";

const projectSchema = new mongoose.Schema(
  {
    workspace: { type: mongoose.Types.ObjectId, ref: "Workspace", required: true },
    name: { type: String, required: true, trim: true, maxlength: 120 },
    parent: { type: mongoose.Types.ObjectId, ref: "Project", default: null }
  },
  { timestamps: true }
);

projectSchema.index({ workspace: 1, parent: 1 });

export const Project = mongoose.model("Project", projectSchema);
