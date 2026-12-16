import {
  IRecommendationQuestion,
  IRecommendationWeights,
  RecommendationConfig,
} from '../models/RecommendationConfig';

export const DEFAULT_RECOMMENDATION_WEIGHTS: IRecommendationWeights = {
  budgetFit: 30,
  useCaseFit: 25,
  camera: 18,
  gaming: 14,
  battery: 13,
  ratingBonus: 5,
};

export const DEFAULT_RECOMMENDATION_QUESTIONS: IRecommendationQuestion[] = [
  {
    id: 'q-budget',
    stepKey: 'budget',
    title: 'What is your comfortable budget?',
    subtitle: 'We prioritize factory-sealed in-stock devices matching your price bracket.',
    isActive: true,
    order: 1,
    options: [
      {
        value: 'under-50k',
        label: 'Under ₹50,000',
        description: 'High-value smartphones, wearables, and studio audio',
        minBudget: 0,
        maxBudget: 50000,
      },
      {
        value: '50k-90k',
        label: '₹50,000 – ₹90,000',
        description: 'Flagship powerhouses and flagship camera contenders',
        minBudget: 50000,
        maxBudget: 90000,
      },
      {
        value: '90k-140k',
        label: '₹90,000 – ₹1,40,000',
        description: 'Pro Max, Ultra, and Titanium flagship devices',
        minBudget: 90000,
        maxBudget: 140000,
      },
      {
        value: '140k-plus',
        label: '₹1,40,000+ (Ultra)',
        description: 'Foldables, Ultimate Edition ceramics, and workstation Macs',
        minBudget: 140000,
        maxBudget: 500000,
      },
    ],
  },
  {
    id: 'q-usecase',
    stepKey: 'useCase',
    title: 'What will you use this device for most?',
    subtitle: 'Guides chipset, optics, display, and ecosystem scoring.',
    isActive: true,
    order: 2,
    options: [
      {
        value: 'photography',
        label: 'Pro Photography & Reels',
        description: 'Periscope telephoto, variable aperture, and studio video',
      },
      {
        value: 'gaming',
        label: 'Gaming & High-FPS Display',
        description: '120Hz LTPO panels, ray tracing, and peak thermal stability',
      },
      {
        value: 'business',
        label: 'Work, AI & Productivity',
        description: 'S-Pen, Titanium durability, large screens, and fast multitasking',
      },
      {
        value: 'everyday',
        label: 'Smooth Daily Flagship',
        description: 'Balanced speed, clean reliability, and effortless pocket ergonomics',
      },
      {
        value: 'audio',
        label: 'Music, ANC & Entertainment',
        description: 'Hi-Res LDAC audio, noise cancellation, and media immersion',
      },
    ],
  },
  {
    id: 'q-camera',
    stepKey: 'camera',
    title: 'How important is camera hardware?',
    subtitle: 'Calibrates scoring for telephoto optics, sensor size, and stabilization.',
    isActive: true,
    order: 3,
    options: [
      {
        value: 'casual',
        label: 'Essential Everyday Shots',
        description: 'Clear social photos and crisp video calls',
      },
      {
        value: 'balanced',
        label: 'Sharp All-Rounder',
        description: 'Great low-light portraits, ultrawide, and 4K stabilization',
      },
      {
        value: 'pro',
        label: 'Flagship Pro Optics',
        description: '5x–10x optical zoom, 200MP / 1-inch sensors & ProRAW video',
      },
    ],
  },
  {
    id: 'q-gaming',
    stepKey: 'gaming',
    title: 'What are your gaming & speed expectations?',
    subtitle: 'Matches flagship silicon, RAM bandwidth, and refresh rate.',
    isActive: true,
    order: 4,
    options: [
      {
        value: 'light',
        label: 'Calls, Messaging & Browsing',
        description: 'Smooth everyday responsiveness',
      },
      {
        value: 'moderate',
        label: 'Multitasking & Casual Gaming',
        description: 'Fast app switching and crisp 120Hz fluidity',
      },
      {
        value: 'heavy',
        label: 'Competitive 3D Gaming',
        description: 'Snapdragon 8 Gen 3 / A17 Pro / M-series sustained graphics',
      },
    ],
  },
  {
    id: 'q-battery',
    stepKey: 'battery',
    title: 'What battery endurance do you need?',
    subtitle: 'Factors in mAh capacity, LTPO power scaling, and fast charging.',
    isActive: true,
    order: 5,
    options: [
      {
        value: 'standard',
        label: 'Standard Day Use',
        description: 'Top up at your desk or bedside overnight',
      },
      {
        value: 'all-day',
        label: 'Full-Day Work & Travel',
        description: 'Reliable 4500+ mAh / ProMotion efficiency through late evening',
      },
      {
        value: 'endurance',
        label: 'Maximum Endurance + HyperCharge',
        description: '5000+ mAh capacity and rapid wired/wireless top-ups',
      },
    ],
  },
];

export async function seedRecommendationsIfEmpty(): Promise<{ seeded: boolean }> {
  const existing = await RecommendationConfig.findOne({ key: 'default' });
  if (existing) {
    return { seeded: false };
  }

  await RecommendationConfig.create({
    key: 'default',
    weights: DEFAULT_RECOMMENDATION_WEIGHTS,
    questions: DEFAULT_RECOMMENDATION_QUESTIONS,
    maxResults: 4,
    mlTimeoutMs: 2500,
  });

  return { seeded: true };
}
