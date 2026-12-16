import mongoose, { Document, Schema } from 'mongoose';

export type RecommendationStepKey = 'budget' | 'useCase' | 'camera' | 'gaming' | 'battery';

export interface IRecommendationOption {
  value: string;
  label: string;
  description?: string;
  minBudget?: number;
  maxBudget?: number;
}

export interface IRecommendationQuestion {
  id: string;
  stepKey: RecommendationStepKey;
  title: string;
  subtitle?: string;
  isActive: boolean;
  order: number;
  options: IRecommendationOption[];
}

export interface IRecommendationWeights {
  budgetFit: number;
  useCaseFit: number;
  camera: number;
  gaming: number;
  battery: number;
  ratingBonus: number;
}

export interface IRecommendationConfig extends Document {
  key: string;
  weights: IRecommendationWeights;
  questions: IRecommendationQuestion[];
  maxResults: number;
  mlTimeoutMs: number;
  updatedBy?: mongoose.Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const optionSchema = new Schema<IRecommendationOption>(
  {
    value: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    description: { type: String, trim: true },
    minBudget: { type: Number, min: 0 },
    maxBudget: { type: Number, min: 0 },
  },
  { _id: false }
);

const questionSchema = new Schema<IRecommendationQuestion>(
  {
    id: { type: String, required: true, trim: true },
    stepKey: {
      type: String,
      enum: ['budget', 'useCase', 'camera', 'gaming', 'battery'],
      required: true,
    },
    title: { type: String, required: true, trim: true },
    subtitle: { type: String, trim: true },
    isActive: { type: Boolean, default: true },
    order: { type: Number, default: 0 },
    options: { type: [optionSchema], default: [] },
  },
  { _id: false }
);

const recommendationConfigSchema = new Schema<IRecommendationConfig>(
  {
    key: { type: String, required: true, unique: true, default: 'default' },
    weights: {
      budgetFit: { type: Number, min: 0, max: 100, default: 30 },
      useCaseFit: { type: Number, min: 0, max: 100, default: 25 },
      camera: { type: Number, min: 0, max: 100, default: 18 },
      gaming: { type: Number, min: 0, max: 100, default: 14 },
      battery: { type: Number, min: 0, max: 100, default: 13 },
      ratingBonus: { type: Number, min: 0, max: 100, default: 5 },
    },
    questions: { type: [questionSchema], default: [] },
    maxResults: { type: Number, min: 1, max: 8, default: 4 },
    mlTimeoutMs: { type: Number, min: 500, max: 10000, default: 2500 },
    updatedBy: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  { timestamps: true }
);

export const RecommendationConfig = mongoose.model<IRecommendationConfig>(
  'RecommendationConfig',
  recommendationConfigSchema
);
