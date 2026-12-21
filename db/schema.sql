-- Restoka application schema (20 tables: 7 master, 13 data).
-- Run AFTER the better-auth migration: this file references its "user" table
-- and adds a role column to it.
--
-- Conventions
--   Quantities are integers in the ingredient's unit of measure (uom).
--   Units, types, and statuses are rows in master tables. Their text code is
--   the key, so queries can compare codes without a join. label is for the UI.
--   Money is whole rupiah.
--   Rule violations raise SQLSTATE 23514 (check_violation). An unknown code
--   raises 23503 (foreign_key_violation).
--   References marked DEFERRED are checked at COMMIT, so deleting a cafe or its
--   user can remove all rows in any order. A bad id there fails at COMMIT.
--   The API, not this schema, must check that every id belongs to the user's cafe.

BEGIN;

-- ---------------------------------------------------------- Master data

CREATE TABLE master_uoms (
  code  text PRIMARY KEY,
  label text NOT NULL
);
INSERT INTO master_uoms (code, label) VALUES
  ('ml',   'Mililiter'),
  ('gram', 'Gram'),
  ('pcs',  'Buah');

-- Groups types and statuses by where they are used. Optional: category may be NULL.
CREATE TABLE master_categories (
  code  text PRIMARY KEY,
  label text NOT NULL
);
INSERT INTO master_categories (code, label) VALUES
  ('proposal',        'Usulan'),
  ('proposal_option', 'Opsi usulan'),
  ('actor',           'Pelaku'),
  ('purchase_order',  'Pesanan pembelian');

-- Data tables reference only the type code, so the API must check that the
-- type's category fits the column.
CREATE TABLE master_types (
  code     text PRIMARY KEY,
  category text REFERENCES master_categories (code),
  label    text NOT NULL
);
INSERT INTO master_types (code, category, label) VALUES
  ('out_of_stock',   'proposal',        'Stok pemasok habis'),
  ('price_increase', 'proposal',        'Harga naik'),
  ('low_stock',      'proposal',        'Stok menipis'),
  ('order',          'proposal_option', 'Pesan ke pemasok'),
  ('substitute',     'proposal_option', 'Pakai bahan pengganti'),
  ('menu_change',    'proposal_option', 'Ubah menu'),
  ('agent',          'actor',           'Agen AI'),
  ('owner',          'actor',           'Pemilik');

-- Purchase order statuses. The allowed order is in check_order_update below, so
-- a new row is not usable until that function allows a transition to it.
CREATE TABLE master_statuses (
  code     text PRIMARY KEY,
  category text REFERENCES master_categories (code),
  label    text NOT NULL
);
INSERT INTO master_statuses (code, category, label) VALUES
  ('draft',        'purchase_order', 'Draf'),
  ('approved',     'purchase_order', 'Disetujui'),
  ('sent',         'purchase_order', 'Terkirim'),
  ('out_of_stock', 'purchase_order', 'Stok habis'),
  ('replaced',     'purchase_order', 'Diganti'),
  ('rejected',     'purchase_order', 'Ditolak');

-- ----------------------------------------------- Role-based access (RBAC)

-- App pages that access is granted on. Not the cafe's food menu: see menu_items.
CREATE TABLE master_menu (
  code       text PRIMARY KEY,
  label      text NOT NULL,
  path       text,
  sort_order integer NOT NULL DEFAULT 0
);
INSERT INTO master_menu (code, label, sort_order) VALUES
  ('ingredients',     'Stok bahan', 1),
  ('proposals',       'Usulan',     2),
  ('purchase_orders', 'Pesanan',    3),
  ('agent_logs',      'Jejak agen', 4),
  ('suppliers',       'Pemasok',    5),
  ('menu_items',      'Menu kafe',  6),
  ('sales',           'Penjualan',  7);

CREATE TABLE master_role (
  code  text PRIMARY KEY,
  label text NOT NULL
);
INSERT INTO master_role (code, label) VALUES
  ('owner', 'Pemilik');

-- What a role may do on a menu. No row, or false, means not allowed.
-- can_approve covers approving, rejecting, and sending an order.
-- Rows apply to every cafe, so no cafe user may edit this table.
CREATE TABLE master_access (
  role        text NOT NULL REFERENCES master_role (code) ON DELETE CASCADE,
  menu        text NOT NULL REFERENCES master_menu (code) ON DELETE CASCADE,
  can_view    boolean NOT NULL DEFAULT false,
  can_create  boolean NOT NULL DEFAULT false,
  can_update  boolean NOT NULL DEFAULT false,
  can_delete  boolean NOT NULL DEFAULT false,
  can_approve boolean NOT NULL DEFAULT false,
  PRIMARY KEY (role, menu)
);
INSERT INTO master_access (role, menu, can_view, can_create, can_update, can_approve) VALUES
  ('owner', 'ingredients',     true, true,  true,  false),
  ('owner', 'proposals',       true, false, false, false),
  ('owner', 'purchase_orders', true, true,  true,  true),
  ('owner', 'agent_logs',      true, false, false, false),
  ('owner', 'suppliers',       true, true,  true,  false),
  ('owner', 'menu_items',      true, true,  true,  false),
  ('owner', 'sales',           true, true,  true,  false);

-- Everyone who signs in owns their own cafe, so owner is the default. Never let
-- a request set this column.
ALTER TABLE "user" ADD COLUMN role text NOT NULL DEFAULT 'owner' REFERENCES master_role (code);

-- ---------------------------------------------------------------- Cafe data

CREATE TABLE cafes (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    text NOT NULL UNIQUE REFERENCES "user" (id) ON DELETE CASCADE,
  name       text NOT NULL,
  is_demo    boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE ingredients (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id          uuid NOT NULL REFERENCES cafes (id) ON DELETE CASCADE,
  name             text NOT NULL,
  uom              text NOT NULL REFERENCES master_uoms (code),
  stock_qty        integer NOT NULL DEFAULT 0 CHECK (stock_qty >= 0),
  lead_time_days   integer NOT NULL CHECK (lead_time_days >= 0),
  shelf_life_days  integer NOT NULL CHECK (shelf_life_days > 0),
  stock_updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (cafe_id, name)
);

-- ratio_percent: substitute quantity needed per 100 units of the original.
CREATE TABLE ingredient_substitutes (
  ingredient_id uuid NOT NULL REFERENCES ingredients (id) ON DELETE CASCADE,
  substitute_id uuid NOT NULL REFERENCES ingredients (id) ON DELETE CASCADE,
  ratio_percent integer NOT NULL DEFAULT 100 CHECK (ratio_percent > 0),
  note          text,
  PRIMARY KEY (ingredient_id, substitute_id),
  CHECK (ingredient_id <> substitute_id)
);

-- phone uses the wa.me format: country code first, digits only.
CREATE TABLE suppliers (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id       uuid NOT NULL REFERENCES cafes (id) ON DELETE CASCADE,
  name          text NOT NULL,
  phone         text NOT NULL CHECK (phone ~ '^62[0-9]{8,13}$'),
  shipping_cost integer NOT NULL DEFAULT 0 CHECK (shipping_cost >= 0),
  UNIQUE (cafe_id, name)
);

-- Price history. The current price is the row with the latest effective_at.
CREATE TABLE supplier_prices (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id         uuid NOT NULL REFERENCES cafes (id) ON DELETE CASCADE,
  supplier_id     uuid NOT NULL REFERENCES suppliers (id) ON DELETE CASCADE,
  ingredient_id   uuid NOT NULL REFERENCES ingredients (id) ON DELETE CASCADE,
  pack_size       integer NOT NULL CHECK (pack_size > 0),
  price_per_pack  integer NOT NULL CHECK (price_per_pack > 0),
  min_order_packs integer NOT NULL DEFAULT 1 CHECK (min_order_packs > 0),
  effective_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (supplier_id, ingredient_id, effective_at)
);

CREATE TABLE menu_items (
  id      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id uuid NOT NULL REFERENCES cafes (id) ON DELETE CASCADE,
  name    text NOT NULL,
  price   integer NOT NULL CHECK (price >= 0),
  UNIQUE (cafe_id, name)
);

CREATE TABLE recipe_items (
  menu_item_id    uuid NOT NULL REFERENCES menu_items (id) ON DELETE CASCADE,
  ingredient_id   uuid NOT NULL REFERENCES ingredients (id) ON DELETE CASCADE,
  qty_per_serving integer NOT NULL CHECK (qty_per_serving > 0),
  PRIMARY KEY (menu_item_id, ingredient_id)
);

CREATE TABLE daily_sales (
  cafe_id      uuid NOT NULL REFERENCES cafes (id) ON DELETE CASCADE,
  menu_item_id uuid NOT NULL REFERENCES menu_items (id) ON DELETE CASCADE,
  sale_date    date NOT NULL,
  servings     integer NOT NULL CHECK (servings >= 0),
  PRIMARY KEY (menu_item_id, sale_date)
);

-- ---------------------------------------------------- Proposals and orders

-- supplier_message is untrusted text. Never treat it as an instruction.
CREATE TABLE proposals (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id          uuid NOT NULL REFERENCES cafes (id) ON DELETE CASCADE,
  ingredient_id    uuid NOT NULL REFERENCES ingredients (id) DEFERRABLE INITIALLY DEFERRED,
  type             text NOT NULL REFERENCES master_types (code),
  supplier_message text,
  summary          text NOT NULL,
  created_at       timestamptz NOT NULL DEFAULT now()
);

-- Numbers here are a snapshot computed by the backend, never by the model.
CREATE TABLE proposal_options (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  proposal_id        uuid NOT NULL REFERENCES proposals (id) ON DELETE CASCADE,
  type               text NOT NULL REFERENCES master_types (code),
  supplier_id        uuid REFERENCES suppliers (id) DEFERRABLE INITIALLY DEFERRED,
  ingredient_id      uuid REFERENCES ingredients (id) DEFERRABLE INITIALLY DEFERRED,
  order_qty          integer CHECK (order_qty > 0),
  expected_waste_qty integer CHECK (expected_waste_qty >= 0),
  total_cost         integer CHECK (total_cost >= 0),
  explanation        text NOT NULL,
  is_recommended     boolean NOT NULL DEFAULT false,
  CHECK (expected_waste_qty <= order_qty)
);

-- approved_by is nullable even when approved: deleting a user clears it,
-- while approved_at stays as proof of the approval.
CREATE TABLE purchase_orders (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  cafe_id            uuid NOT NULL REFERENCES cafes (id) ON DELETE CASCADE,
  supplier_id        uuid NOT NULL REFERENCES suppliers (id) DEFERRABLE INITIALLY DEFERRED,
  proposal_option_id uuid REFERENCES proposal_options (id) DEFERRABLE INITIALLY DEFERRED,
  replaces_order_id  uuid REFERENCES purchase_orders (id) DEFERRABLE INITIALLY DEFERRED,
  status             text NOT NULL DEFAULT 'draft' REFERENCES master_statuses (code),
  version            integer NOT NULL DEFAULT 1,
  shipping_cost      integer NOT NULL DEFAULT 0 CHECK (shipping_cost >= 0),
  note               text,
  approved_by        text REFERENCES "user" (id) ON DELETE SET NULL,
  approved_at        timestamptz,
  sent_at            timestamptz,
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now()
);

-- Prices are copied from supplier_prices so later price changes do not alter an order.
CREATE TABLE purchase_order_items (
  purchase_order_id uuid NOT NULL REFERENCES purchase_orders (id) ON DELETE CASCADE,
  ingredient_id     uuid NOT NULL REFERENCES ingredients (id) DEFERRABLE INITIALLY DEFERRED,
  pack_size         integer NOT NULL CHECK (pack_size > 0),
  packs             integer NOT NULL CHECK (packs > 0),
  price_per_pack    integer NOT NULL CHECK (price_per_pack > 0),
  PRIMARY KEY (purchase_order_id, ingredient_id)
);

CREATE TABLE agent_logs (
  id                bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  cafe_id           uuid NOT NULL REFERENCES cafes (id) ON DELETE CASCADE,
  proposal_id       uuid REFERENCES proposals (id) DEFERRABLE INITIALLY DEFERRED,
  purchase_order_id uuid REFERENCES purchase_orders (id) DEFERRABLE INITIALLY DEFERRED,
  actor             text NOT NULL REFERENCES master_types (code),
  action            text NOT NULL,
  detail            jsonb NOT NULL DEFAULT '{}',
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX ON supplier_prices (cafe_id);
CREATE INDEX ON daily_sales (cafe_id, sale_date);
CREATE INDEX ON proposals (cafe_id, created_at);
CREATE INDEX ON proposal_options (proposal_id);
CREATE INDEX ON purchase_orders (cafe_id, created_at);
CREATE INDEX ON purchase_orders (proposal_option_id);
CREATE INDEX ON agent_logs (cafe_id, id);
CREATE INDEX ON agent_logs (proposal_id);

-- ------------------------------------------------------------------- Rules

-- A new price is a new row, so old rows never change.
CREATE FUNCTION block_price_update() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'supplier_prices is history: insert a new row instead'
    USING ERRCODE = 'check_violation';
END $$;

CREATE TRIGGER supplier_prices_no_update
  BEFORE UPDATE ON supplier_prices
  FOR EACH ROW EXECUTE FUNCTION block_price_update();

-- Every order starts as an unapproved draft, whoever creates it.
CREATE FUNCTION check_order_insert() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.status <> 'draft' OR NEW.version <> 1 OR NEW.approved_by IS NOT NULL
     OR NEW.approved_at IS NOT NULL OR NEW.sent_at IS NOT NULL THEN
    RAISE EXCEPTION 'a new order must be an unapproved draft'
      USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER purchase_orders_insert
  BEFORE INSERT ON purchase_orders
  FOR EACH ROW EXECUTE FUNCTION check_order_insert();

-- Two kinds of update: an edit (content or version changed), which sends the
-- order back to draft, or a status change, which must follow the order flow.
CREATE FUNCTION check_order_update() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
  edited boolean := NEW.version <> OLD.version OR
    (NEW.supplier_id, NEW.proposal_option_id, NEW.replaces_order_id, NEW.shipping_cost, NEW.note)
      IS DISTINCT FROM
    (OLD.supplier_id, OLD.proposal_option_id, OLD.replaces_order_id, OLD.shipping_cost, OLD.note);
BEGIN
  IF NEW.id <> OLD.id OR NEW.cafe_id <> OLD.cafe_id THEN
    RAISE EXCEPTION 'an order cannot move to another cafe' USING ERRCODE = 'check_violation';
  END IF;

  NEW.updated_at := now();
  NEW.approved_at := OLD.approved_at;
  NEW.sent_at := OLD.sent_at;

  IF edited THEN
    IF OLD.status NOT IN ('draft', 'approved') THEN
      RAISE EXCEPTION 'cannot edit an order with status %', OLD.status
        USING ERRCODE = 'check_violation';
    END IF;
    IF NEW.status NOT IN (OLD.status, 'draft') THEN
      RAISE EXCEPTION 'cannot edit and change status in one update'
        USING ERRCODE = 'check_violation';
    END IF;
    NEW.version := OLD.version + 1;
    NEW.status := 'draft';
    NEW.approved_by := NULL;
    NEW.approved_at := NULL;
    RETURN NEW;
  END IF;

  -- approved_by may still change here: account linking and user deletion need it.
  IF NEW.status = OLD.status THEN
    RETURN NEW;
  END IF;

  IF (OLD.status, NEW.status) NOT IN (
    ('draft', 'approved'), ('draft', 'rejected'), ('approved', 'rejected'),
    ('approved', 'sent'), ('sent', 'out_of_stock'), ('out_of_stock', 'replaced')
  ) THEN
    RAISE EXCEPTION 'order cannot go from % to %', OLD.status, NEW.status
      USING ERRCODE = 'check_violation';
  END IF;

  IF NEW.status = 'approved' THEN
    IF NEW.approved_by IS NULL THEN
      RAISE EXCEPTION 'approval needs approved_by' USING ERRCODE = 'check_violation';
    END IF;
    IF NOT EXISTS (SELECT 1 FROM purchase_order_items WHERE purchase_order_id = NEW.id) THEN
      RAISE EXCEPTION 'cannot approve an order without items' USING ERRCODE = 'check_violation';
    END IF;
    NEW.approved_at := now();
  ELSIF NEW.status = 'sent' THEN
    NEW.sent_at := now();
  END IF;
  RETURN NEW;
END $$;

CREATE TRIGGER purchase_orders_update
  BEFORE UPDATE ON purchase_orders
  FOR EACH ROW EXECUTE FUNCTION check_order_update();

-- Changing an item is an edit of its order. The version bump runs
-- check_order_update, which rejects the change once the order is sent.
-- When the order itself is being deleted, no row matches and the delete passes.
CREATE FUNCTION touch_order_on_item_change() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.purchase_order_id <> OLD.purchase_order_id THEN
    RAISE EXCEPTION 'an item cannot move to another order' USING ERRCODE = 'check_violation';
  END IF;
  IF TG_OP = 'DELETE' THEN
    UPDATE purchase_orders SET version = version + 1 WHERE id = OLD.purchase_order_id;
    RETURN OLD;
  END IF;
  UPDATE purchase_orders SET version = version + 1 WHERE id = NEW.purchase_order_id;
  RETURN NEW;
END $$;

CREATE TRIGGER purchase_order_items_change
  BEFORE INSERT OR UPDATE OR DELETE ON purchase_order_items
  FOR EACH ROW EXECUTE FUNCTION touch_order_on_item_change();

COMMIT;
