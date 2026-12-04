-- Defense against existing or future broad permissive policies. Public asset
-- downloads bypass RLS, but all authenticated writes and private reads stay denied.
begin;
create policy marketplace_reserved_buckets_guard on storage.objects
as restrictive for all to anon, authenticated
using (bucket_id not in ('website-assets','marketplace-product-images','business-logos','storefront-banners','seller-documents','pending-uploads'))
with check (bucket_id not in ('website-assets','marketplace-product-images','business-logos','storefront-banners','seller-documents','pending-uploads'));
commit;
