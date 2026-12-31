/** A photo on its workspace's gallery host (`<slug>.<baseDomain>`), the link every notification email uses. */
export function buildTenantPhotoUrl(input: { slug: string | null | undefined, baseDomain: string, photoId: string }) {
  const host = input.slug ? `${input.slug}.${input.baseDomain}` : input.baseDomain
  return `https://${host}/photos/${encodeURIComponent(input.photoId)}`
}
