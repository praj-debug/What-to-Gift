-- Apply to the production D1 database before enabling CALENDAR_NEW_YEAR_OFFER_ENABLED.
-- A discounted order reserves one of five slots until it is successfully paid.
-- Unpaid Razorpay orders remain reserved until the provider is conclusively reconciled.
CREATE VIEW IF NOT EXISTS new_year_offer_status AS
SELECT COALESCE(SUM(CASE WHEN status='paid' THEN 1 ELSE 0 END),0) AS paid,
       COALESCE(SUM(CASE WHEN status<>'paid' THEN 1 ELSE 0 END),0) AS reserved
FROM orders WHERE COALESCE(json_extract(details,'$.ownerOrder'),0)<>1
 AND json_extract(details,'$.promotion')='new-year-2027';
CREATE TRIGGER IF NOT EXISTS new_year_offer_guard BEFORE INSERT ON orders
WHEN json_extract(NEW.details,'$.promotion')='new-year-2027'
BEGIN
 SELECT CASE WHEN COALESCE((SELECT paid+reserved FROM new_year_offer_status),5)>=5
 THEN RAISE(ABORT,'WTG_OFFER_SLOTS_HELD') END;
 SELECT CASE WHEN NOT EXISTS (SELECT 1 FROM json_each(NEW.details,'$.items') WHERE json_extract(value,'$.id')='calendar' AND json_extract(value,'$.quantity')>=1)
 THEN RAISE(ABORT,'WTG_OFFER_INVALID') END;
END;
CREATE TABLE IF NOT EXISTS order_sheet_exports (
 reference TEXT PRIMARY KEY REFERENCES orders(reference),
 synced_at TEXT NOT NULL
);
