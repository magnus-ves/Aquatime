// Supabase-prosjektet ligger i EU (eu-north-1, Stockholm). Nøkkelen er publiserbar og trygg i nettleseren;
// tilgang styres av radnivåsikkerhet i databasen.
export const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL ?? 'https://rftreeavpmxnzlsyuxpx.supabase.co';
export const SUPABASE_KEY =
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? 'sb_publishable_pRrPCHLrQxJCwAuE1jpnjQ_FDZ1LSoh';
export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000';
export const IMAGE_BUCKET = 'post-images';
export function imageUrl(path: string) {
  return `${SUPABASE_URL}/storage/v1/object/public/${IMAGE_BUCKET}/${path}`;
}
