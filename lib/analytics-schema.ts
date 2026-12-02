import type { DatabaseSync } from "node:sqlite";
export function installAnalytics(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE web_sessions (
      id TEXT PRIMARY KEY, started INTEGER NOT NULL, last_seen INTEGER NOT NULL, day TEXT NOT NULL,
      source TEXT NOT NULL, medium TEXT NOT NULL, campaign TEXT NOT NULL,
      seq INTEGER NOT NULL DEFAULT 0, reported_ms INTEGER NOT NULL DEFAULT 0, active_ms INTEGER NOT NULL DEFAULT 0,
      budget_since INTEGER NOT NULL, packets INTEGER NOT NULL DEFAULT 0
    );
    CREATE INDEX web_sessions_day ON web_sessions(day);
    CREATE INDEX web_sessions_expiry ON web_sessions(last_seen);
    CREATE TABLE web_steps (
      session TEXT NOT NULL REFERENCES web_sessions(id) ON DELETE CASCADE,
      step TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY(session,step)
    );
    CREATE TABLE web_booking_links (
      booking TEXT PRIMARY KEY REFERENCES bookings(id), session TEXT NOT NULL REFERENCES web_sessions(id) ON DELETE CASCADE
    );
    CREATE INDEX web_links_session ON web_booking_links(session);
    CREATE TABLE web_daily (
      day TEXT NOT NULL, source TEXT NOT NULL, medium TEXT NOT NULL, campaign TEXT NOT NULL,
      visits INTEGER NOT NULL, active_ms INTEGER NOT NULL, opened INTEGER NOT NULL, conditions INTEGER NOT NULL,
      address INTEGER NOT NULL, schedule INTEGER NOT NULL, estimate INTEGER NOT NULL,
      work_conv INTEGER NOT NULL, demo_conv INTEGER NOT NULL, any_conv INTEGER NOT NULL,
      PRIMARY KEY(day,source,medium,campaign)
    );
    CREATE TABLE web_booking_daily (
      day TEXT NOT NULL, source TEXT NOT NULL, medium TEXT NOT NULL, campaign TEXT NOT NULL,
      demo INTEGER NOT NULL, n INTEGER NOT NULL, PRIMARY KEY(day,source,medium,campaign,demo)
    );
    CREATE TABLE web_rate_window (id INTEGER PRIMARY KEY CHECK(id=1), since INTEGER NOT NULL, packets INTEGER NOT NULL);
    CREATE VIEW web_visit_metrics AS SELECT s.day,s.source,s.medium,s.campaign,1 AS visits,s.active_ms,
      EXISTS(SELECT 1 FROM web_steps WHERE session=s.id AND step='open') AS opened,
      EXISTS(SELECT 1 FROM web_steps WHERE session=s.id AND step='conditions') AS conditions,
      EXISTS(SELECT 1 FROM web_steps WHERE session=s.id AND step='address') AS address,
      EXISTS(SELECT 1 FROM web_steps WHERE session=s.id AND step='schedule') AS schedule,
      EXISTS(SELECT 1 FROM web_steps WHERE session=s.id AND step='estimate') AS estimate,
      EXISTS(SELECT 1 FROM web_booking_links l JOIN bookings b ON b.id=l.booking WHERE l.session=s.id AND b.notice!='demo') AS work_conv,
      EXISTS(SELECT 1 FROM web_booking_links l JOIN bookings b ON b.id=l.booking WHERE l.session=s.id AND b.notice='demo') AS demo_conv,
      EXISTS(SELECT 1 FROM web_booking_links WHERE session=s.id) AS any_conv,
      s.last_seen
    FROM web_sessions s;
    PRAGMA user_version=4;
  `);
  db.prepare("INSERT INTO settings(key,value) VALUES('analytics_since',?)").run(new Date().toISOString());
}
