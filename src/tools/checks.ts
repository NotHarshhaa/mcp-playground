const SECRET = /password|passwd|secret|token(?!s|i[sz])|api_?key|private_?key/i
/** DB_PASSWORD_FILE, TOKEN_URL or TOKEN_LIMIT describe a secret without holding one. */
const ABOUT_A_SECRET = /_(file|path|dir|url|uri|name|id|ttl|limit|count|length|expiry|expires_in)$/i

/** Whether a setting looks like a credential written out in plain text. References such as $TOKEN are fine. */
export function isPlainSecret(name: string, value: unknown): boolean {
  const text = String(value ?? '')
    .trim()
    .replace(/^(["'])(.*)\1$/, '$2')
  return SECRET.test(name) && !ABOUT_A_SECRET.test(name) && text !== '' && !text.startsWith('$')
}

/** Whether an image has neither a version tag nor a digest. A registry port is not a tag. */
export function isUnpinnedImage(image: string): boolean {
  const tag = image.split('/').pop()!.split(':')[1]
  return !image.includes('@sha256:') && (!tag || tag === 'latest')
}
