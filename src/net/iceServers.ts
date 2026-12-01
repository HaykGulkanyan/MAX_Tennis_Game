/**
 * The ICE servers every PeerJS peer in the game uses.
 *
 * PeerJS ships a default list whose TURN relays (eu-0/us-0.turn.peerjs.com) no
 * longer resolve in DNS. Without a relay, two players who cannot reach each
 * other directly (mobile data, strict home routers, school and office networks,
 * VPNs) can never open a data channel, so we replace that list outright.
 *
 * STUN alone covers most home connections. For the rest a TURN relay is
 * required, and every free public one now needs an account, so its details are
 * supplied at build time rather than committed:
 *
 *   VITE_TURN_URLS        comma-separated, e.g.
 *                         turn:global.relay.metered.ca:80,turns:global.relay.metered.ca:443?transport=tcp
 *   VITE_TURN_USERNAME
 *   VITE_TURN_CREDENTIAL
 *
 * Put them in `.env.local` for local builds, and in the repository's Actions
 * variables for the GitHub Pages build (see .github/workflows/deploy.yml).
 * These values end up in the shipped JavaScript; that is unavoidable for a
 * static site, so use credentials that are only good for TURN.
 */

const STUN_SERVERS: RTCIceServer[] = [
  { urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

/** Read a Vite env var without assuming `import.meta.env` exists (Node checks). */
function env(name: string): string {
  const all = (import.meta as { env?: Record<string, unknown> }).env;
  const value = all?.[name];
  return typeof value === 'string' ? value.trim() : '';
}

function turnServers(): RTCIceServer[] {
  const urls = env('VITE_TURN_URLS')
    .split(',')
    .map((u) => u.trim())
    .filter(Boolean);
  if (urls.length === 0) return [];
  return [
    {
      urls,
      username: env('VITE_TURN_USERNAME'),
      credential: env('VITE_TURN_CREDENTIAL'),
    },
  ];
}

export const ICE_SERVERS: RTCIceServer[] = [...STUN_SERVERS, ...turnServers()];

/** True when a TURN relay was configured for this build. */
export const HAS_TURN = ICE_SERVERS.length > STUN_SERVERS.length;

/** Options for every `new Peer(...)`. */
export const PEER_OPTIONS = {
  debug: 0,
  config: { iceServers: ICE_SERVERS },
} as const;
