import { monthlyAmount } from './planned-summary';
import { PlannedTransaction } from './planned-transaction.model';

export type PlannedSortKey = 'NAME' | 'AMOUNT' | 'MONTHLY' | 'CATEGORY' | 'START_DATE';
export type SortDirection = 'asc' | 'desc';

export interface PlannedSort {
  key: PlannedSortKey;
  direction: SortDirection;
}

/** `direction` is the one to start with: the biggest amounts first, everything else ascending. */
export const PLANNED_SORT_OPTIONS: (PlannedSort & { label: string })[] = [
  { key: 'NAME', label: 'Name', direction: 'asc' },
  { key: 'AMOUNT', label: 'Amount', direction: 'desc' },
  { key: 'MONTHLY', label: 'Amount per month', direction: 'desc' },
  { key: 'CATEGORY', label: 'Category', direction: 'asc' },
  { key: 'START_DATE', label: 'Start date', direction: 'asc' },
];

/**
 * A sorted copy. Transactions without a value (no category, or no monthly amount because they're one-time or have
 * ended) go last in both directions, and ties are ordered by name.
 */
export function sortPlanned(
  transactions: PlannedTransaction[],
  sort: PlannedSort,
  today: string,
): PlannedTransaction[] {
  const sign = sort.direction === 'asc' ? 1 : -1;
  return transactions
    .map((t) => ({ t, value: sortValue(t, sort.key, today) }))
    .sort((a, b) => {
      if (a.value === null || b.value === null) {
        return (
          Number(a.value === null) - Number(b.value === null) || a.t.name.localeCompare(b.t.name)
        );
      }
      return sign * compare(a.value, b.value) || a.t.name.localeCompare(b.t.name);
    })
    .map(({ t }) => t);
}

function sortValue(
  t: PlannedTransaction,
  key: PlannedSortKey,
  today: string,
): string | number | null {
  switch (key) {
    case 'NAME':
      return t.name;
    case 'AMOUNT':
      return t.amount;
    case 'MONTHLY':
      return monthlyAmount(t, today);
    case 'CATEGORY':
      return t.category?.name ?? null;
    case 'START_DATE':
      return t.startDate;
  }
}

function compare(a: string | number, b: string | number): number {
  return typeof a === 'number' && typeof b === 'number'
    ? a - b
    : String(a).localeCompare(String(b));
}
