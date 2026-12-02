-- Migration: add product_status review queue to fake_hair_products.
-- Run once in Supabase SQL editor.
--
-- New products uploaded via /api/business/hair-seller/catalog land as
-- 'pending_review'. Admin flips to 'approved' in /admin/vendors.
-- The matcher in qoyl-beta should filter WHERE product_status = 'approved'
-- (or use the view below).

alter table fake_hair_products
  add column if not exists product_status text
    not null default 'pending_review'
    check (product_status in ('pending_review', 'approved', 'rejected'));

-- Existing products: approve them so nothing disappears for current sellers.
update fake_hair_products
  set product_status = 'approved'
  where product_status = 'pending_review';

-- View for the matcher to use — only approved products.
-- In qoyl-beta's fakeHairMatcher.ts, query this view instead of the raw table.
create or replace view fake_hair_products_live as
  select * from fake_hair_products where product_status = 'approved';

-- Grant the anon/authenticated roles read access to the view if needed.
-- (The service role used by the matcher already bypasses RLS.)
