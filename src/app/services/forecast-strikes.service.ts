import { computed, inject, Injectable, linkedSignal } from '@angular/core';
import { AuthService } from './auth.service';

/**
 * The occurrences crossed out of forecasts (see `occurrenceKey`), shared by the dashboard and the forecast page.
 * Only a what-if: it's kept in memory, changes nothing on the server, and starts empty for each user.
 */
@Injectable({ providedIn: 'root' })
export class ForecastStrikesService {
  private readonly auth = inject(AuthService);
  // Its own computed, so a token refresh (new session, same user) doesn't reset the keys.
  private readonly userId = computed(() => this.auth.user()?.id);
  private readonly keys = linkedSignal<number | undefined, ReadonlySet<string>>({
    source: this.userId,
    computation: () => new Set(),
  });

  readonly struck = computed(() => this.keys());

  toggle(key: string): void {
    const next = new Set(this.keys());
    if (!next.delete(key)) {
      next.add(key);
    }
    this.keys.set(next);
  }

  restore(keys: string[]): void {
    const next = new Set(this.keys());
    keys.forEach((key) => next.delete(key));
    this.keys.set(next);
  }
}
