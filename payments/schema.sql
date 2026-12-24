-- Private D1 database. Use dashboard access only; never expose this table publicly.
CREATE TABLE IF NOT EXISTS orders (
 reference TEXT PRIMARY KEY, receipt TEXT NOT NULL UNIQUE, details TEXT NOT NULL,
 amount INTEGER NOT NULL CHECK(amount>0), shipping INTEGER NOT NULL CHECK(shipping>=0),
 status TEXT NOT NULL CHECK(status IN ('creating','created','paid')),
 razorpay_order_id TEXT UNIQUE, payment_id TEXT UNIQUE,
 created_at TEXT NOT NULL, paid_at TEXT
);
CREATE INDEX IF NOT EXISTS orders_status_idx ON orders(status,created_at);
