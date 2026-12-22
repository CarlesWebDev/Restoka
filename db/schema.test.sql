-- Checks the rules in schema.sql. Needs the better-auth tables and schema.sql.
-- Everything is rolled back, so it leaves no data behind.
-- Run: psql "$DATABASE_URL" -v ON_ERROR_STOP=1 -f db/schema.test.sql

BEGIN;

-- Runs a statement that must fail on a rule or an unknown code.
CREATE FUNCTION pg_temp.must_fail(label text, stmt text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN
    EXECUTE stmt;
  EXCEPTION WHEN check_violation OR foreign_key_violation THEN
    RAISE NOTICE 'ok: %', label;
    RETURN;
  END;
  RAISE EXCEPTION 'FAILED: % was allowed', label;
END $$;

CREATE FUNCTION pg_temp.must_be(label text, ok boolean) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF ok IS NOT TRUE THEN RAISE EXCEPTION 'FAILED: %', label; END IF;
  RAISE NOTICE 'ok: %', label;
END $$;

INSERT INTO "user" (id, name, email, "emailVerified") VALUES
  ('test-former', 'Pemilik lama', 'former@example.test', true),
  ('test-owner', 'Pemilik', 'owner@example.test', true);

DO $$
DECLARE
  cafe uuid; milk uuid; sup uuid; po uuid; empty_po uuid; prop uuid; opt uuid; v integer; n integer;
BEGIN
  INSERT INTO cafes (user_id, name) VALUES ('test-former', 'Kafe Uji') RETURNING id INTO cafe;
  INSERT INTO ingredients (cafe_id, name, uom, stock_qty, lead_time_days, shelf_life_days)
    VALUES (cafe, 'Susu UHT', 'ml', 24000, 1, 5) RETURNING id INTO milk;
  INSERT INTO suppliers (cafe_id, name, phone) VALUES (cafe, 'Pemasok A', '6281200000001') RETURNING id INTO sup;
  INSERT INTO supplier_prices (cafe_id, supplier_id, ingredient_id, pack_size, price_per_pack, min_order_packs)
    VALUES (cafe, sup, milk, 1000, 18000, 60);

  PERFORM pg_temp.must_fail('unknown uom is rejected',
    format('UPDATE ingredients SET uom = ''liter'' WHERE id = %L', milk));
  PERFORM pg_temp.must_fail('unknown proposal type is rejected',
    format('INSERT INTO proposals (cafe_id, ingredient_id, type, summary) VALUES (%L, %L, ''x'', ''x'')', cafe, milk));
  PERFORM pg_temp.must_fail('unknown actor is rejected',
    format('INSERT INTO agent_logs (cafe_id, actor, action) VALUES (%L, ''x'', ''x'')', cafe));
  PERFORM pg_temp.must_fail('a uom in use cannot be deleted', 'DELETE FROM master_uoms WHERE code = ''ml''');
  PERFORM pg_temp.must_fail('unknown type category is rejected',
    'INSERT INTO master_types (code, category, label) VALUES (''x'', ''x'', ''x'')');
  PERFORM pg_temp.must_fail('unknown status category is rejected',
    'INSERT INTO master_statuses (code, category, label) VALUES (''x'', ''x'', ''x'')');
  INSERT INTO master_types (code, label) VALUES ('test-type', 'Uji');
  INSERT INTO master_statuses (code, label) VALUES ('test-status', 'Uji');
  PERFORM pg_temp.must_be('category is optional',
    (SELECT category IS NULL FROM master_types WHERE code = 'test-type')
    AND (SELECT category IS NULL FROM master_statuses WHERE code = 'test-status'));
  -- RBAC: the same lookup the API will use.
  PERFORM pg_temp.must_be('a new user is an owner and may approve orders',
    (SELECT a.can_approve FROM "user" u JOIN master_access a ON a.role = u.role
      WHERE u.id = 'test-former' AND a.menu = 'purchase_orders'));
  INSERT INTO master_role (code, label) VALUES ('test-role', 'Uji');
  UPDATE "user" SET role = 'test-role' WHERE id = 'test-former';
  PERFORM pg_temp.must_be('a role without access rows may do nothing',
    NOT EXISTS (SELECT 1 FROM "user" u JOIN master_access a ON a.role = u.role WHERE u.id = 'test-former'));
  INSERT INTO master_access (role, menu, can_view) VALUES ('test-role', 'purchase_orders', true);
  PERFORM pg_temp.must_be('access not granted defaults to false',
    (SELECT can_view AND NOT (can_create OR can_update OR can_delete OR can_approve)
       FROM master_access WHERE role = 'test-role'));
  PERFORM pg_temp.must_fail('a role in use cannot be deleted', 'DELETE FROM master_role WHERE code = ''test-role''');
  PERFORM pg_temp.must_fail('unknown role is rejected', 'UPDATE "user" SET role = ''x'' WHERE id = ''test-former''');
  UPDATE "user" SET role = 'owner' WHERE id = 'test-former';
  DELETE FROM master_role WHERE code = 'test-role';
  PERFORM pg_temp.must_be('deleting a role removes its access',
    NOT EXISTS (SELECT 1 FROM master_access WHERE role = 'test-role'));

  PERFORM pg_temp.must_fail('old price cannot be updated',
    format('UPDATE supplier_prices SET price_per_pack = 1 WHERE supplier_id = %L', sup));
  PERFORM pg_temp.must_fail('order cannot be created as approved',
    format('INSERT INTO purchase_orders (cafe_id, supplier_id, status, approved_by) VALUES (%L, %L, ''approved'', ''test-former'')', cafe, sup));

  INSERT INTO purchase_orders (cafe_id, supplier_id) VALUES (cafe, sup) RETURNING id INTO empty_po;
  PERFORM pg_temp.must_fail('order without items cannot be approved',
    format('UPDATE purchase_orders SET status = ''approved'', approved_by = ''test-former'' WHERE id = %L', empty_po));

  INSERT INTO purchase_orders (cafe_id, supplier_id) VALUES (cafe, sup) RETURNING id INTO po;
  INSERT INTO purchase_order_items VALUES (po, milk, 1000, 60, 18000);
  PERFORM pg_temp.must_fail('draft cannot be sent',
    format('UPDATE purchase_orders SET status = ''sent'' WHERE id = %L', po));
  PERFORM pg_temp.must_fail('unknown status is rejected',
    format('UPDATE purchase_orders SET status = ''x'' WHERE id = %L', po));
  PERFORM pg_temp.must_fail('approval needs an owner',
    format('UPDATE purchase_orders SET status = ''approved'' WHERE id = %L', po));

  -- Stale version: the API's approve query must match zero rows.
  SELECT version INTO v FROM purchase_orders WHERE id = po;
  UPDATE purchase_order_items SET packs = 61 WHERE purchase_order_id = po;
  UPDATE purchase_orders SET status = 'approved', approved_by = 'test-former' WHERE id = po AND version = v;
  GET DIAGNOSTICS n = ROW_COUNT;
  PERFORM pg_temp.must_be('stale version approves nothing', n = 0);

  UPDATE purchase_orders SET status = 'approved', approved_by = 'test-former' WHERE id = po AND version = v + 1;
  PERFORM pg_temp.must_be('current version approves',
    (SELECT status = 'approved' AND approved_at IS NOT NULL FROM purchase_orders WHERE id = po));

  UPDATE purchase_order_items SET packs = 60 WHERE purchase_order_id = po;
  PERFORM pg_temp.must_be('item edit returns the order to draft and clears approval',
    (SELECT status = 'draft' AND version = v + 2 AND approved_by IS NULL AND approved_at IS NULL
       FROM purchase_orders WHERE id = po));

  UPDATE purchase_orders SET status = 'approved', approved_by = 'test-former' WHERE id = po;
  UPDATE purchase_orders SET note = 'Antar pagi' WHERE id = po;
  PERFORM pg_temp.must_be('order edit returns the order to draft',
    (SELECT status = 'draft' AND approved_at IS NULL FROM purchase_orders WHERE id = po));

  UPDATE purchase_orders SET status = 'approved', approved_by = 'test-former' WHERE id = po;
  UPDATE purchase_orders SET status = 'sent' WHERE id = po;
  PERFORM pg_temp.must_fail('sent order cannot be edited',
    format('UPDATE purchase_orders SET note = ''x'' WHERE id = %L', po));
  PERFORM pg_temp.must_fail('items of a sent order cannot be edited',
    format('UPDATE purchase_order_items SET packs = 1 WHERE purchase_order_id = %L', po));
  PERFORM pg_temp.must_fail('items of a sent order cannot be deleted',
    format('DELETE FROM purchase_order_items WHERE purchase_order_id = %L', po));
  PERFORM pg_temp.must_fail('sent order cannot be rejected',
    format('UPDATE purchase_orders SET status = ''rejected'' WHERE id = %L', po));

  UPDATE purchase_orders SET status = 'out_of_stock' WHERE id = po;
  UPDATE purchase_orders SET status = 'replaced' WHERE id = po;

  -- Fill every table that points at orders, proposals, or suppliers.
  INSERT INTO proposals (cafe_id, ingredient_id, type, summary)
    VALUES (cafe, milk, 'out_of_stock', 'Stok pemasok habis') RETURNING id INTO prop;
  INSERT INTO proposal_options (proposal_id, type, supplier_id, ingredient_id, order_qty, expected_waste_qty, total_cost, explanation)
    VALUES (prop, 'order', sup, milk, 36000, 0, 717000, 'Pesan 36 liter') RETURNING id INTO opt;
  PERFORM pg_temp.must_fail('unknown option type is rejected',
    format('UPDATE proposal_options SET type = ''x'' WHERE id = %L', opt));
  INSERT INTO purchase_orders (cafe_id, supplier_id, proposal_option_id, replaces_order_id) VALUES (cafe, sup, opt, po);
  INSERT INTO agent_logs (cafe_id, proposal_id, purchase_order_id, actor, action) VALUES (cafe, prop, po, 'owner', 'approve_order');

  -- The cafe moves to another account, then the old account is deleted.
  UPDATE cafes SET user_id = 'test-owner' WHERE id = cafe;
  DELETE FROM "user" WHERE id = 'test-former';
  PERFORM pg_temp.must_be('cafe and approval proof survive deleting the old account',
    (SELECT approved_by IS NULL AND approved_at IS NOT NULL FROM purchase_orders WHERE id = po));

  -- Deleting a cafe removes everything, sent orders included.
  -- IMMEDIATE runs the deferred checks now instead of at COMMIT.
  BEGIN
    DELETE FROM cafes WHERE id = cafe;
    SET CONSTRAINTS ALL IMMEDIATE;
    PERFORM pg_temp.must_be('deleting a cafe removes its orders and logs',
      NOT EXISTS (SELECT 1 FROM purchase_orders WHERE cafe_id = cafe)
      AND NOT EXISTS (SELECT 1 FROM agent_logs WHERE cafe_id = cafe));
    RAISE EXCEPTION USING ERRCODE = 'P0099'; -- undo the delete for the next check
  EXCEPTION WHEN SQLSTATE 'P0099' THEN NULL;
  END;

  SET CONSTRAINTS ALL DEFERRED;
  DELETE FROM "user" WHERE id = 'test-owner';
  SET CONSTRAINTS ALL IMMEDIATE;
  PERFORM pg_temp.must_be('deleting a user removes the cafe', NOT EXISTS (SELECT 1 FROM cafes WHERE id = cafe));
END $$;

ROLLBACK;
