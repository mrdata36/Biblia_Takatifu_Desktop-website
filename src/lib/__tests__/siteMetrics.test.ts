import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  VISIT_SESSION_KEY,
  getUtcDateKey,
  maskDeviceId,
  mergeActiveUsers,
  readLocalVisitorMetrics,
  recordVisitLocal,
  shouldAcceptMetricsUpdate,
  type SiteMetricsSummary,
  type StorageLike,
} from '../siteMetrics';

function makeMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('siteMetrics helpers', () => {
  it('masks device IDs cleanly for privacy', () => {
    assert.equal(maskDeviceId('DEV-9F8A-1234-2B4C'), 'DEV-9F•••2B4C');
    assert.equal(maskDeviceId('ABCD1234'), 'AB•••34');
    assert.equal(maskDeviceId('ABC'), 'A•••C');
    assert.equal(maskDeviceId('   '), '—');
  });

  it('prevents double-counting visits in the same session', () => {
    const session = makeMemoryStorage();
    const local = makeMemoryStorage();
    const now = new Date('2026-12-26T10:00:00Z');

    const first = recordVisitLocal(session, local, now);
    assert.equal(first.isNewSessionVisit, true);
    assert.equal(first.metrics.totalVisitors, 1);
    assert.equal(first.metrics.todayVisitors, 1);
    assert.equal(session.getItem(VISIT_SESSION_KEY), '1');

    const refresh = recordVisitLocal(session, local, now);
    assert.equal(refresh.isNewSessionVisit, false);
    assert.equal(refresh.metrics.totalVisitors, 1);
    assert.equal(refresh.metrics.todayVisitors, 1);
  });

  it('rolls over todayVisitors when UTC date changes while preserving totalVisitors', () => {
    const sessionDay1 = makeMemoryStorage();
    const sessionDay2 = makeMemoryStorage();
    const local = makeMemoryStorage();

    recordVisitLocal(sessionDay1, local, new Date('2026-12-25T12:00:00Z'));
    const beforeDay2 = readLocalVisitorMetrics(local, new Date('2026-12-26T09:00:00Z'));
    assert.equal(beforeDay2.totalVisitors, 1);
    assert.equal(beforeDay2.todayVisitors, 0);
    assert.equal(beforeDay2.todayDate, getUtcDateKey(new Date('2026-12-26T09:00:00Z')));

    const day2Visit = recordVisitLocal(
      sessionDay2,
      local,
      new Date('2026-12-26T09:00:00Z')
    );
    assert.equal(day2Visit.metrics.totalVisitors, 2);
    assert.equal(day2Visit.metrics.todayVisitors, 1);
  });

  it('prevents stale snapshots and local fallbacks from overwriting live metrics', () => {
    const apiResult: SiteMetricsSummary = {
      totalVisitors: 5,
      todayVisitors: 2,
      todayDate: '2026-12-26',
      activeUsersCount: 1,
      baseVisitors: 0,
      baseActiveUsers: 0,
      source: 'api',
      updatedAt: '2026-12-26T10:00:05.000Z',
    };
    const staleSnapshot: SiteMetricsSummary = {
      ...apiResult,
      totalVisitors: 4,
      todayVisitors: 1,
      source: 'firestore',
      updatedAt: '2026-12-26T10:00:00.000Z',
    };
    const staleSameTimeSnapshot: SiteMetricsSummary = {
      ...apiResult,
      totalVisitors: 4,
      todayVisitors: 1,
      source: 'firestore',
      updatedAt: '2026-12-26T10:00:05.000Z',
    };
    const localFallback: SiteMetricsSummary = {
      ...apiResult,
      totalVisitors: 6,
      todayVisitors: 3,
      source: 'local',
    };
    const newerFirestore: SiteMetricsSummary = {
      ...apiResult,
      totalVisitors: 6,
      todayVisitors: 3,
      activeUsersCount: 2,
      source: 'firestore',
      updatedAt: '2026-12-26T10:01:00.000Z',
    };

    // Wait for in-flight visit API instead of flashing pre-increment Firestore snapshot
    assert.equal(shouldAcceptMetricsUpdate(null, staleSnapshot, true), false);
    assert.equal(shouldAcceptMetricsUpdate(null, apiResult, true), true);

    // Reject stale older snapshot or local fallback
    assert.equal(shouldAcceptMetricsUpdate(apiResult, staleSnapshot, false), false);
    assert.equal(shouldAcceptMetricsUpdate(apiResult, staleSameTimeSnapshot, false), false);
    assert.equal(shouldAcceptMetricsUpdate(apiResult, localFallback, false), false);

    // Accept strictly newer live snapshot
    assert.equal(shouldAcceptMetricsUpdate(apiResult, newerFirestore, false), true);
  });

  it('merges online licenses and manual active user records sorted by newest date', () => {
    const merged = mergeActiveUsers(
      [
        {
          licenseKey: 'BTK-AAAA-BBBB-CCCC',
          customerName: 'Neema Church',
          status: 'active',
          boundDeviceIds: ['DEV-1111-2222-3333'],
          activatedAt: '2026-12-20T10:00:00.000Z',
          createdAt: '2026-12-19T10:00:00.000Z',
        },
        {
          licenseKey: 'BTK-DDDD-EEEE-FFFF',
          status: 'unused',
          boundDeviceIds: [],
          createdAt: '2026-12-21T10:00:00.000Z',
        },
      ],
      [
        {
          id: 'manual_1',
          deviceId: 'DEV-9999-8888-7777',
          label: 'WhatsApp Key',
          source: 'temp_master_key',
          status: 'active',
          lastSeenAt: '2026-12-26T08:00:00.000Z',
          createdAt: '2026-12-26T08:00:00.000Z',
          storageOrigin: 'local',
        },
      ]
    );

    assert.equal(merged.length, 2);
    assert.equal(merged[0].deviceId, 'DEV-9999-8888-7777');
    assert.equal(merged[0].source, 'temp_master_key');
    assert.equal(merged[1].deviceId, 'DEV-1111-2222-3333');
    assert.equal(merged[1].source, 'online_license');
  });
});
