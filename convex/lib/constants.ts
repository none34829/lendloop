export const CATEGORIES = [
  { value: "power-tools", label: "Power tools" },
  { value: "hand-tools", label: "Hand tools" },
  { value: "garden", label: "Garden" },
  { value: "kitchen", label: "Kitchen" },
  { value: "camping", label: "Camping" },
  { value: "cleaning", label: "Cleaning" },
  { value: "painting", label: "Painting & decorating" },
  { value: "moving", label: "Moving & lifting" },
  { value: "events", label: "Party & events" },
  { value: "other", label: "Other" },
] as const;

export type Category = (typeof CATEGORIES)[number]["value"];

export const CONDITIONS = [
  { value: "like-new", label: "Like new", hint: "Barely used, no marks." },
  { value: "good", label: "Good", hint: "Works perfectly, light wear." },
  { value: "fair", label: "Fair", hint: "Works fine, clearly used." },
  { value: "well-loved", label: "Well-loved", hint: "Does the job. Has stories." },
] as const;

export type Condition = (typeof CONDITIONS)[number]["value"];

export const LOAN_STATUSES = ["pending", "approved", "declined", "cancelled", "returned"] as const;

export type LoanStatus = (typeof LOAN_STATUSES)[number];

export const LOAN_EVENTS = [
  "loan.requested",
  "loan.approved",
  "loan.declined",
  "loan.cancelled",
  "loan.returned",
] as const;

export type LoanEvent = (typeof LOAN_EVENTS)[number];

export const LIMITS = {
  toolName: { min: 2, max: 60 },
  description: { min: 10, max: 280 },
  note: { max: 280 },
  removalReason: { min: 4, max: 200 },
  loanLengthDays: 30,
  bookingHorizonDays: 120,
  openRequestsPerBorrower: 10,
} as const;

export function categoryLabel(value: Category): string {
  return CATEGORIES.find((c) => c.value === value)?.label ?? value;
}

export function conditionLabel(value: Condition): string {
  return CONDITIONS.find((c) => c.value === value)?.label ?? value;
}
