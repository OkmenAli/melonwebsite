// Only server-side operators can publish approved assets. No seller upload API yet.
export const marketplaceBuckets = [
  { id: "website-assets", public: true, fileSizeLimit: 10 * 1024 * 1024, allowedMimeTypes: ["image/png", "image/jpeg", "image/webp", "image/avif", "image/gif"] },
  { id: "marketplace-product-images", public: true, fileSizeLimit: 10 * 1024 * 1024, allowedMimeTypes: ["image/png", "image/jpeg", "image/webp", "image/avif"] },
  { id: "business-logos", public: true, fileSizeLimit: 5 * 1024 * 1024, allowedMimeTypes: ["image/png", "image/jpeg", "image/webp", "image/avif"] },
  { id: "storefront-banners", public: true, fileSizeLimit: 10 * 1024 * 1024, allowedMimeTypes: ["image/png", "image/jpeg", "image/webp", "image/avif"] },
  { id: "seller-documents", public: false, fileSizeLimit: 10 * 1024 * 1024, allowedMimeTypes: ["application/pdf", "image/png", "image/jpeg"] },
  { id: "pending-uploads", public: false, fileSizeLimit: 10 * 1024 * 1024, allowedMimeTypes: ["application/pdf", "image/png", "image/jpeg", "image/webp", "image/avif"] },
] as const;
