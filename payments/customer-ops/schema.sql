-- Apply to wtg-live-orders, after taking a D1 bookmark. Additive only.
-- No payment, COD, stock, or private product tables are changed.
CREATE TABLE IF NOT EXISTS ops_delivery (
 reference TEXT PRIMARY KEY,
 stage TEXT NOT NULL DEFAULT 'confirmed' CHECK(stage IN ('confirmed','packing','dispatched','out_for_delivery','delivered','exception')),
 shipments TEXT NOT NULL DEFAULT '[]',
 updated_at TEXT NOT NULL,
 packed_at TEXT,
 dispatched_at TEXT,
 out_for_delivery_at TEXT,
 delivered_at TEXT,
 last_checked_at TEXT,
 sheet_dirty INTEGER NOT NULL DEFAULT 1 CHECK(sheet_dirty IN(0,1))
);
CREATE TABLE IF NOT EXISTS ops_sheet_receipts (
 reference TEXT PRIMARY KEY,
 synced_at TEXT NOT NULL,
 payment_status TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS ops_email (
 event_id TEXT PRIMARY KEY,
 reference TEXT NOT NULL,
 event_kind TEXT NOT NULL CHECK(event_kind IN('confirmed','packing','dispatched','out_for_delivery','delivered','exception')),
 state TEXT NOT NULL DEFAULT 'pending' CHECK(state IN('pending','sending','sent','review','suppressed')),
 attempts INTEGER NOT NULL DEFAULT 0,
 next_attempt INTEGER NOT NULL DEFAULT 0,
 lease_until INTEGER,
 sent_at TEXT,
 provider_id TEXT,
 error TEXT,
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS ops_email_dispatch ON ops_email(state,next_attempt,created_at);
CREATE TABLE IF NOT EXISTS ops_challenges (
 id TEXT PRIMARY KEY, email_hash TEXT NOT NULL, code_hash TEXT NOT NULL,
 expires_at INTEGER NOT NULL, attempts INTEGER NOT NULL DEFAULT 0, consumed INTEGER NOT NULL DEFAULT 0
);
CREATE INDEX IF NOT EXISTS ops_challenge_expiry ON ops_challenges(expires_at);
CREATE TABLE IF NOT EXISTS ops_sessions (
 token_hash TEXT PRIMARY KEY, email TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS ops_session_expiry ON ops_sessions(expires_at);
CREATE TABLE IF NOT EXISTS ops_limits (
 key TEXT NOT NULL, bucket INTEGER NOT NULL, count INTEGER NOT NULL,
 PRIMARY KEY(key,bucket)
);
CREATE TABLE IF NOT EXISTS ops_lease (name TEXT PRIMARY KEY, until_ms INTEGER NOT NULL);
-- Fields already present in the current Google Sheet: A:Z. New fields AA:AJ remain additive.
-- This view includes successfully verified prepaid orders and genuine COD records only.
CREATE VIEW IF NOT EXISTS ops_confirmed_orders AS
 SELECT reference, details, amount, shipping, 'Razorpay' AS method, status,
 payment_id, created_at, paid_at, COALESCE(paid_at,created_at) AS confirmed_at
 FROM orders WHERE status='paid' AND COALESCE(json_extract(details,'$.ownerOrder'),0)<>1
 UNION ALL
 SELECT reference, details, amount, shipping, 'COD' AS method, status,
 NULL AS payment_id, created_at, NULL AS paid_at, created_at AS confirmed_at
 FROM cod_orders;
