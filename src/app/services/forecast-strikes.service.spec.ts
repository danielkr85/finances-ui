import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { User } from '../models/auth.model';
import { TEST_USER } from '../testing/auth-fixtures';
import { AuthService } from './auth.service';
import { ForecastStrikesService } from './forecast-strikes.service';

describe('ForecastStrikesService', () => {
  it('toggles and restores keys, and starts over for another user', () => {
    const user = signal<User | null>(TEST_USER);
    TestBed.configureTestingModule({ providers: [{ provide: AuthService, useValue: { user } }] });
    const service = TestBed.inject(ForecastStrikesService);

    ['a', 'b', 'c', 'c'].forEach((key) => service.toggle(key));
    expect([...service.struck()]).toEqual(['a', 'b']);
    service.restore(['a']);
    expect([...service.struck()]).toEqual(['b']);

    user.set({ ...TEST_USER, displayName: 'Renamed' });
    expect(service.struck().size).toBe(1);
    user.set({ ...TEST_USER, id: 2 });
    expect(service.struck().size).toBe(0);
  });
});
