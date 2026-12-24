import { describe, expect, it } from 'vitest';
import { daysLeft, trashLimit } from './trash';

const now = Date.UTC(2026, 11, 25, 12);
const ago = (days: number) => new Date(now - days * 86_400_000).toISOString();

describe('corbeille', () => {
	it('jours restants', () => {
		expect(daysLeft(ago(0), now)).toBe(30);
		expect(daysLeft(ago(0.5), now)).toBe(30);
		expect(daysLeft(ago(29.5), now)).toBe(1);
		expect(daysLeft(ago(31), now)).toBe(1);
	});
	it('limite : 30 jours avant', () => expect(trashLimit(now).toISOString()).toBe(ago(30)));
});
