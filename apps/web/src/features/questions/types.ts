export type QuestionType = "single" | "multiple" | "text" | "scale" | "hybrid";

export type QuestionDomain =
  | "artist_sop"
  | "project_creation"
  | "image"
  | "comic"
  | "provider"
  | "feedback";

export type QuestionOption = {
  optionKey: string;
  label: string;
  value: string;
  description?: string;
  subtitle?: string;
  imageUrl?: string;
  tags?: string[];
  mapsTo?: Record<string, unknown>;
  metadata?: Record<string, unknown>;
};

export type QuestionResolvedValue =
  | string
  | string[]
  | number
  | {
      selectedValues: string[];
      customText?: string;
      text: string;
      mapsTo?: Record<string, unknown>;
    };

export type QuestionDefinition = {
  questionKey: string;
  domain: QuestionDomain;
  type: QuestionType;
  title: string;
  description?: string;
  required?: boolean;
  outputNodeType?: string;
  options: QuestionOption[];
  version: number;
  metadata?: Record<string, unknown>;
};

export type QuestionAnswer = {
  questionKey: string;
  selectedOptionKeys: string[];
  selectedOptionValues?: string[];
  customText?: string;
  resolvedValue: QuestionResolvedValue;
  resolvedText?: string;
  mapsTo?: Record<string, unknown>;
  source: "user" | "ai_suggested" | "default";
  answeredAt: string;
  version: number;
};
