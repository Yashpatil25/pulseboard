import './setup-env.js';
import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { env } from '../src/config/env.js';
import { isPrivateAddress, assertPublicTarget } from '../src/services/urlGuard.js';

describe('SSRF guard', () => {
  it('flags private, loopback and metadata addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.10', '169.254.169.254', '::1', 'fd00::1', '::ffff:127.0.0.1']) {
      assert.equal(isPrivateAddress(ip), true, ip);
    }
  });

  it('allows public addresses', () => {
    for (const ip of ['8.8.8.8', '1.1.1.1', '2606:4700:4700::1111']) {
      assert.equal(isPrivateAddress(ip), false, ip);
    }
  });

  it('blocks internal targets when private targets are not allowed', async () => {
    env.allowPrivateTargets = false;
    try {
      await assert.rejects(assertPublicTarget('http://169.254.169.254/latest/meta-data'));
      await assert.rejects(assertPublicTarget('http://[::1]:8080/'));
      await assert.rejects(assertPublicTarget('http://localhost:5000/'));
    } finally {
      env.allowPrivateTargets = true;
    }
  });
});
