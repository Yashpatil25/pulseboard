import { lookup } from 'node:dns/promises';
import { BlockList, isIP } from 'node:net';
import { env } from '../config/env.js';

// The server fetches URLs that users type in, so without this a user could make it
// probe internal services or the cloud metadata endpoint (169.254.169.254) - SSRF.
const blocked = new BlockList();
[
  ['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8],
  ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16],
].forEach(([net, prefix]) => blocked.addSubnet(net, prefix, 'ipv4'));
[['::', 128], ['::1', 128], ['fc00::', 7], ['fe80::', 10]]
  .forEach(([net, prefix]) => blocked.addSubnet(net, prefix, 'ipv6'));

export function isPrivateAddress(address) {
  const mapped = address.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/i); // IPv4-mapped IPv6
  const ip = mapped ? mapped[1] : address;
  return blocked.check(ip, isIP(ip) === 6 ? 'ipv6' : 'ipv4');
}

/** Resolves the URL's host and throws if any address is private. */
export async function assertPublicTarget(url) {
  if (env.allowPrivateTargets) return;
  const host = new URL(url).hostname.replace(/^\[|\]$/g, '');
  const addresses = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addresses.some((a) => isPrivateAddress(a.address))) {
    throw new Error('Target resolves to a private or internal address');
  }
}
