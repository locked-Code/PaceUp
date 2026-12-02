import type { FeedbackStatus } from "@/lib/types";

export const RATING_LABELS = ["Very poor", "Poor", "Okay", "Good", "Excellent"] as const;

export interface SurveyQuestion {
  id: string;
  question: string;
  options: string[];
}

/** Quick survey shown on the feedback page. Answers are stored with the entry. */
export const SURVEY_QUESTIONS: SurveyQuestion[] = [
  {
    id: "ease",
    question: "How easy was PaceUp to use today?",
    options: ["Very hard", "Hard", "Okay", "Easy", "Very easy"],
  },
  {
    id: "value",
    question: "Does PaceUp feel worth its price?",
    options: ["Not at all", "Not really", "Maybe", "Yes", "Absolutely"],
  },
  {
    id: "next",
    question: "What should we improve first?",
    options: ["Planning", "Teamwork", "AI assists", "Billing", "Speed", "Design", "Something else"],
  },
  {
    id: "recommend",
    question: "Would you recommend PaceUp?",
    options: ["Never", "Unlikely", "Maybe", "Likely", "Definitely"],
  },
];

export const FEEDBACK_STATUSES: { value: FeedbackStatus; label: string; description: string }[] = [
  { value: "received", label: "Received", description: "Logged and waiting for a first review." },
  { value: "in_consideration", label: "In consideration", description: "Being evaluated against the roadmap." },
  { value: "thinking", label: "Thinking about it", description: "Interesting, but no decision yet." },
  { value: "in_progress", label: "In progress", description: "Being built or fixed right now." },
  { value: "done", label: "Done", description: "Shipped or resolved." },
  { value: "canceled", label: "Canceled", description: "Will not be pursued." },
];

export function feedbackStatusLabel(status: FeedbackStatus): string {
  return FEEDBACK_STATUSES.find((entry) => entry.value === status)?.label ?? status;
}
