import { z } from "zod";

// All money in this app is a whole number of PAISE (₹1 = 100 paise).
// Whole numbers can't have rounding errors, unlike 0.1 + 0.2 = 0.30000000000000004.

// Largest single movement we accept: ₹1 crore = 1,00,00,000 rupees = 1,000,000,000 paise.
export const MAX_AMOUNT_PAISE = 1_000_000_000;

// The one rule every amount must pass. This line alone blocks the tutorial's
// negative-amount bug: -100, 0, 10.5 and "100" are all rejected.
export const AmountSchema = z.number().int().positive().max(MAX_AMOUNT_PAISE);
