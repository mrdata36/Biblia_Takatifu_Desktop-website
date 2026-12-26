import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  VISIT_SESSION_KEY,
  getLocalDateKey,
  maskDeviceId,
  mergeActiveUsers,
  readLocalVisitorMetrics,
  recordVisitLocal,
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

  it('rolls over todayVisitors when date changes while preserving totalVisitors', () => {
    const sessionDay1 = makeMemoryStorage();
    const sessionDay2 = makeMemoryStorage();
    const local = makeMemoryStorage();

    recordVisitLocal(sessionDay1, local, new Date(2026, 11, 25, 12, 0, 0));
    const beforeDay2 = readLocalVisitorMetrics(local, new Date(2026, 11, 26, 9, 0, 0));
    assert.equal(beforeDay2.totalVisitors, 1);
    assert.equal(beforeDay2.todayVisitors, 0);
    assert.equal(beforeDay2.todayDate, getLocalDateKey(new Date(2026, 11, 26, 9, 0, 0)));

    const day2Visit = recordVisitLocal(
      sessionDay2,
      local,
      new Date(2026, 11, 26, 9, 0, 0)
    );
    assert.equal(day2Visit.metrics.totalVisitors, 2);
    assert.equal(day2Visit.metrics.todayVisitors, 1);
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
