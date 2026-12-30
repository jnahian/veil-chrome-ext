const { test } = require('node:test');
const assert = require('node:assert/strict');
const { compile, fake } = require('../../extension/detect.js');

// The outline of a value: every digit as 9, lowercase letter as a, uppercase as A.
const shape = (s) => s.replace(/\d/g, '9').replace(/[a-z]/g, 'a').replace(/[A-Z]/g, 'A');

// Checks that a placeholder has the same outline as the original but another value.
function sameShape(type, original) {
  const out = fake(type, original);
  assert.equal(shape(out), shape(original), `${original} became ${out}`);
  assert.notEqual(out, original);
  return out;
}

test('fake: the same value always gets the same placeholder, and other values get another', () => {
  assert.equal(fake('money', '$1,240.50'), fake('money', '$1,240.50'));
  assert.notEqual(fake('money', '$1,240.50'), fake('money', '$1,240.51'));
});

test('fake money: keeps the symbol, grouping, decimals and length', () => {
  for (const v of ['$1,240.50', '1.240,50 €', 'Rs. 1,00,000', 'USD 99', 'US$3.2m', '₹3 lakh', '-$5']) {
    const out = sameShape('money', v);
    assert.equal(out.replace(/\d/g, ''), v.replace(/\d/g, ''));
    assert.doesNotMatch(out, /^\D*0\d/, 'no new leading zero');
  }
  assert.match(fake('money', '$0.50'), /^\$0\.\d\d$/);
});

test('fake email: a made-up address at example.com', () => {
  const out = fake('email', 'jane.doe+work@mail.example.co.uk');
  assert.match(out, /^[a-z]+\.[a-z]+@example\.com$/);
  assert.notEqual(out, fake('email', 'sam@corp.io'));
});

test('fake phone: keeps the country code, a leading zero and the separators', () => {
  assert.match(sameShape('phone', '+880 1712-345678'), /^\+880 /);
  assert.match(sameShape('phone', '01712345678'), /^0[1-9]/);
  sameShape('phone', '(555) 123-4567');
});

test('fake card and IBAN: keep the first digit or country code and the spacing', () => {
  assert.match(sameShape('card', '4242 4242 4242 4242'), /^4/);
  assert.match(sameShape('iban', 'DE89 3704 0044 0532 0130 00'), /^DE/);
  assert.match(sameShape('iban', 'GB82WEST12345698765432'), /^GB\d\d[A-Z]{4}/);
});

test('fake key: keeps the prefix that names the kind of key', () => {
  assert.match(sameShape('key', 'sk_live_abc123DEF456ghi'), /^sk_live_/);
  assert.match(sameShape('key', 'ghp_abcdefghijklmnopqrstuvwxyz0123456789'), /^ghp_/);
  assert.match(sameShape('key', 'AKIAIOSFODNN7EXAMPLE'), /^AKIA/);
  assert.match(sameShape('key', 'xoxb-1234567890-abcdefghij'), /^xoxb-/);
});

test('fake ip: IPv4 stays in range, and IPv6 keeps its groups and its "::"', () => {
  for (const v of ['192.168.1.10', '8.8.8.8', '255.255.255.255']) {
    const out = fake('ip', v);
    assert.notEqual(out, v);
    assert.deepEqual(out.split('.').map((o) => o.length), v.split('.').map((o) => o.length));
    assert.ok(out.split('.').every((o) => +o <= 255 && String(+o) === o), out);
  }
  assert.match(fake('ip', '2001:db8::8a2e:370:7334'), /^[\da-f]{4}:[\da-f]{3}::[\da-f]{4}:[\da-f]{3}:[\da-f]{4}$/);
  assert.match(fake('ip', 'FE80::1'), /^[\dA-F]{4}::[\dA-F]$/);
  assert.match(fake('ip', '::ffff:192.168.1.10'), /^::[\da-f]{4}:\d{3}\.\d{3}\.\d\.\d\d$/);
});

test('fake crypto: keeps the prefix and the alphabet of the address', () => {
  assert.match(fake('crypto', '0x52908400098527886E0F7030069857D2E4169EE7'), /^0x[\dA-F]{40}$/);
  assert.match(fake('crypto', '0xde709f2102306220921060314715629080e2fb77'), /^0x[\da-f]{40}$/);
  assert.match(fake('crypto', '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'), /^1[1-9A-HJ-NP-Za-km-z]{33}$/);
  assert.match(fake('crypto', 'bc1qar0srrr7xfkvy5l643lydnw9re59gtzzwf5mdq'), /^bc1q[02-9ac-hj-np-z]{38}$/);
  assert.notEqual(fake('crypto', '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa'), '1A1zP1eP5QGefi2DMPTfTL5SLmv7DivfNa');
});

test('fake uuid: hex digits change, dashes and case stay', () => {
  assert.match(fake('uuid', '123e4567-e89b-12d3-a456-426614174000'), /^[\da-f]{8}(-[\da-f]{4}){3}-[\da-f]{12}$/);
  assert.match(fake('uuid', '550E8400-E29B-41D4-A716-446655440000'), /^[\dA-F]{8}(-[\dA-F]{4}){3}-[\dA-F]{12}$/);
});

test('fake custom: letters and digits change, case and punctuation stay', () => {
  sameShape('custom', 'Project Falcon');
  sameShape('custom', 'INV-2201');
});

test('find: each span names its type, and a custom entry is "custom"', () => {
  assert.deepEqual(
    compile({ types: ['money', 'email'], custom: ['Falcon'] }).find('Pay $5 to jane@example.com for Falcon'),
    [[4, 6, 'money'], [10, 26, 'email'], [31, 37, 'custom']],
  );
});
