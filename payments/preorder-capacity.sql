-- Apply privately to D1 after schema.sql and cod-migration.sql. No live amounts are seeded.
CREATE TABLE IF NOT EXISTS preorder_capacity (
 product_id TEXT PRIMARY KEY CHECK(product_id IN ('calendar','futures','little-reset')),
 capacity INTEGER NOT NULL CHECK(capacity>=0)
);
CREATE VIEW IF NOT EXISTS preorder_remaining AS
WITH committed AS (
 SELECT json_extract(i.value,'$.id') AS product_id, SUM(CAST(json_extract(i.value,'$.quantity') AS INTEGER)) AS qty
 FROM orders o, json_each(o.details,'$.items') i
 WHERE COALESCE(json_extract(o.details,'$.ownerOrder'),0)<>1
 GROUP BY 1
 UNION ALL
 SELECT json_extract(i.value,'$.id') AS product_id, SUM(CAST(json_extract(i.value,'$.quantity') AS INTEGER)) AS qty
 FROM cod_orders o, json_each(o.details,'$.items') i
 WHERE o.status<>'cod_cancelled'
 GROUP BY 1
)
SELECT c.product_id, MAX(0,c.capacity-COALESCE((SELECT SUM(qty) FROM committed WHERE committed.product_id=c.product_id),0)) AS remaining
FROM preorder_capacity c;
-- SQLite statements run atomically. A new payment order holds capacity before Razorpay order creation.
-- Never release a reservation merely because the buyer closed the checkout window. An owner must
-- reconcile the provider's state before changing capacity; there may be delayed capture/webhooks.
CREATE TRIGGER IF NOT EXISTS preorder_online_guard BEFORE INSERT ON orders
WHEN COALESCE(json_extract(NEW.details,'$.ownerOrder'),0)<>1
BEGIN
 SELECT CASE WHEN EXISTS (
  SELECT 1 FROM json_each(NEW.details,'$.items') i
  WHERE json_extract(i.value,'$.id')<>'little-reset' AND CAST(json_extract(i.value,'$.quantity') AS INTEGER)>
   COALESCE((SELECT remaining FROM preorder_remaining WHERE product_id=json_extract(i.value,'$.id')),0)
 ) THEN RAISE(ABORT,'WTG_CAPACITY_EXCEEDED') END;
END;
CREATE TRIGGER IF NOT EXISTS preorder_cod_guard BEFORE INSERT ON cod_orders
BEGIN
 SELECT CASE WHEN EXISTS (
  SELECT 1 FROM json_each(NEW.details,'$.items') i
  WHERE json_extract(i.value,'$.id')<>'little-reset' AND CAST(json_extract(i.value,'$.quantity') AS INTEGER)>
   COALESCE((SELECT remaining FROM preorder_remaining WHERE product_id=json_extract(i.value,'$.id')),0)
 ) THEN RAISE(ABORT,'WTG_CAPACITY_EXCEEDED') END;
END;
