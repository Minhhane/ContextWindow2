import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseAntigravityResponse } from './antigravity.js';
import {
  advanceResetIfExpired,
  buildLiveRecommendation,
  computeNextReset,
  estimateExhaustionTime,
  formatResetCountdown,
  UsageSampleTracker,
} from './timeUtils.js';
import { getByJsonPath } from './custom.js';
import { isAllowedHost, isAllowedOrigin, maskSecret, redactSensitive } from '../security.js';
import type { ProviderUsage } from '../../shared/types.js';

describe('parseAntigravityResponse', () => {
  it('parses standard groups with camelCase buckets', () => {
    const raw = {
      groups: [
        {
          displayName: 'Gemini Models',
          buckets: [
            {
              bucketId: 'gemini-weekly',
              displayName: 'Weekly Limit',
              window: 'weekly',
              resetTime: '2026-12-30T08:46:20Z',
              remainingFraction: 0.87,
            },
            {
              bucketId: 'gemini-5h',
              displayName: 'Five Hour Limit',
              window: '5h',
              resetTime: '2026-12-26T12:00:00Z',
              remainingFraction: 0.88,
            },
          ],
        },
        {
          displayName: 'Claude and GPT models',
          buckets: [
            {
              bucketId: '3p-weekly',
              window: 'weekly',
              resetTime: '2026-12-29T14:30:00Z',
              remainingFraction: 0.5,
            },
            {
              bucketId: '3p-5h',
              window: '5h',
              remainingFraction: 1.0,
            },
          ],
        },
      ],
    };

    const groups = parseAntigravityResponse(raw);
    assert.equal(groups.length, 2);
    assert.equal(groups[0].displayName, 'Gemini Models');
    assert.equal(groups[0].windows[0].label, 'Weekly limit');
    assert.equal(groups[0].windows[0].remainingPct, 87);
    assert.equal(groups[0].windows[1].remainingPct, 88);
    assert.equal(groups[1].windows[0].remainingPct, 50);
    assert.equal(groups[1].windows[1].remainingPct, 100);
    assert.equal(groups[1].windows[1].resetAt, undefined);
  });

  it('handles nested response wrapper, snake_case, proto3 zero omission, and unknown buckets', () => {
    const raw = {
      response: {
        groups: [
          {
            display_name: 'Experimental Pool',
            buckets: [
              {
                bucket_id: 'custom-experimental',
                display_name: 'Daily burst',
                reset_time: '2026-12-27T00:00:00Z',
                // remainingFraction omitted => 0 when reset_time is present
              },
            ],
          },
        ],
      },
    };
    const groups = parseAntigravityResponse(raw);
    assert.equal(groups.length, 1);
    assert.equal(groups[0].windows[0].id, 'custom-experimental');
    assert.equal(groups[0].windows[0].label, 'Daily burst');
    assert.equal(groups[0].windows[0].remainingPct, 0);
  });

  it('returns empty array on invalid input', () => {
    assert.deepEqual(parseAntigravityResponse(null), []);
    assert.deepEqual(parseAntigravityResponse({}), []);
    assert.deepEqual(parseAntigravityResponse('bad'), []);
  });
});

describe('timeUtils', () => {
  it('formats countdowns accurately', () => {
    const now = Date.parse('2026-12-26T09:00:00Z');
    assert.equal(formatResetCountdown('2026-12-28T03:30:00Z', now), 'Resets in 1d 18h');
    assert.equal(formatResetCountdown('2026-12-26T12:47:00Z', now), 'Resets in 3h 47m');
    assert.equal(formatResetCountdown('2026-12-26T09:15:00Z', now), 'Resets in 15m');
    assert.equal(formatResetCountdown('2026-12-26T08:00:00Z', now), 'Resetting soon');
    assert.equal(formatResetCountdown(undefined, now), null);
  });

  it('computes and rolls over reset cycles', () => {
    const now = Date.parse('2026-12-26T10:00:00Z');
    const next5h = computeNextReset('5h', now);
    assert.equal(Date.parse(next5h) - now, 5 * 3600_000);

    const expired = advanceResetIfExpired('2026-12-26T09:00:00Z', '5h', 5, now);
    assert.equal(expired.rolledOver, true);
    assert.ok(Date.parse(expired.nextResetAt) > now);

    const active = advanceResetIfExpired('2026-12-26T12:00:00Z', '5h', 5, now);
    assert.equal(active.rolledOver, false);
  });

  it('estimates exhaustion only after >=30m of decreasing samples', () => {
    const t0 = Date.parse('2026-12-26T09:00:00Z');
    // <30m => null
    assert.equal(
      estimateExhaustionTime([
        { ts: t0, remainingPct: 80 },
        { ts: t0 + 15 * 60_000, remainingPct: 70 },
      ]),
      null
    );
    // Flat => null
    assert.equal(
      estimateExhaustionTime([
        { ts: t0, remainingPct: 80 },
        { ts: t0 + 40 * 60_000, remainingPct: 80 },
      ]),
      null
    );
    // >=30m decreasing (60% -> 50% in 60 min => 50% left => ~300 min remaining)
    const eta = estimateExhaustionTime([
      { ts: t0, remainingPct: 60 },
      { ts: t0 + 60 * 60_000, remainingPct: 50 },
    ]);
    assert.ok(eta);
    assert.equal(Date.parse(eta!), t0 + 360 * 60_000);
  });

  it('fires threshold alerts once per reset cycle and keeps RAM bounded', () => {
    const tracker = new UsageSampleTracker();
    const provider: ProviderUsage = {
      id: 'ag',
      type: 'antigravity',
      name: 'Antigravity',
      source: 'live',
      updatedAt: new Date().toISOString(),
      status: 'ok',
      windows: [{ id: 'w1', label: 'Weekly limit', remainingPct: 18, resetAt: '2026-12-30T00:00:00Z' }],
    };

    const first = tracker.checkThresholdAlerts([provider]);
    assert.equal(first.length, 1);
    const duplicate = tracker.checkThresholdAlerts([provider]);
    assert.equal(duplicate.length, 0);

    // Bounded history memory check (simulate 1000 ticks)
    const base = Date.now();
    for (let i = 0; i < 1000; i += 1) {
      tracker.recordAndEstimate('ag:w1', 100 - (i % 50) * 0.5, base + i * 60_000);
    }
    assert.ok(tracker.getHistorySize() <= 180);
  });

  it('builds recommendation strictly from live providers', () => {
    const providers: ProviderUsage[] = [
      {
        id: 'ag',
        type: 'antigravity',
        name: 'Antigravity',
        source: 'live',
        status: 'ok',
        updatedAt: new Date().toISOString(),
        windows: [],
        groups: [
          {
            id: 'g',
            displayName: 'Gemini Models',
            windows: [{ id: 'gemini-weekly', label: 'Weekly limit', remainingPct: 86 }],
          },
          {
            id: 'c',
            displayName: 'Claude and GPT models',
            windows: [{ id: '3p-weekly', label: 'Weekly limit', remainingPct: 50 }],
          },
        ],
      },
      {
        id: 'manual1',
        type: 'manual',
        name: 'Manual Plan',
        source: 'manual',
        status: 'ok',
        updatedAt: new Date().toISOString(),
        windows: [{ id: 'm', label: 'Monthly', remainingPct: 10 }],
      },
    ];
    const rec = buildLiveRecommendation(providers);
    assert.ok(rec?.includes('Gemini còn 86% tuần'));
    assert.ok(rec?.includes('Claude còn 50% tuần'));
    assert.ok(!rec?.includes('Manual'));
  });
});

describe('custom JSON path & security', () => {
  it('safely extracts nested JSON paths and blocks prototype traversal', () => {
    const obj = { data: { buckets: [{ remaining: 42 }] } };
    assert.equal(getByJsonPath(obj, 'data.buckets[0].remaining'), 42);
    assert.equal(getByJsonPath(obj, '__proto__.polluted'), undefined);
  });

  it('masks secrets and redacts sensitive fields', () => {
    assert.equal(maskSecret('sk-or-v1-1234567890abcdef'), 'sk-…cdef');
    assert.equal(maskSecret(''), null);
    const redacted = redactSensitive({
      email: 'user@example.com',
      csrfToken: 'super-secret-value',
      ok: true,
    }) as Record<string, unknown>;
    assert.equal(redacted.email, '[REDACTED]');
    assert.equal(redacted.csrfToken, '[REDACTED]');
    assert.equal(redacted.ok, true);
  });

  it('validates allowed Host and Origin headers', () => {
    assert.equal(isAllowedHost('localhost:4173'), true);
    assert.equal(isAllowedHost('127.0.0.1:4174'), true);
    assert.equal(isAllowedHost('evil.example.com'), false);
    assert.equal(isAllowedOrigin('http://localhost:4173'), true);
    assert.equal(isAllowedOrigin('https://evil.example.com'), false);
  });
});
