-- Run once in the existing D1 database. Does not modify existing payment orders.
CREATE TABLE IF NOT EXISTS cod_orders (
 reference TEXT PRIMARY KEY, details TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount > 0),
 shipping INTEGER NOT NULL CHECK(shipping >= 0),
 status TEXT NOT NULL CHECK(status IN ('cod_pending','cod_confirmed','cod_dispatched','cod_paid','cod_cancelled')),
 created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS cod_orders_status_idx ON cod_orders(status,created_at);

CREATE TABLE IF NOT EXISTS checkout_limits (
 ip_hash TEXT NOT NULL, bucket INTEGER NOT NULL, count INTEGER NOT NULL,
 PRIMARY KEY(ip_hash,bucket)
);