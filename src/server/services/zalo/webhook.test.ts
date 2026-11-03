import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { eventUserId, parseStudentCodeCommand, signEvent, verifySignature } from './webhook';

describe('verifySignature', () => {
  const raw = JSON.stringify({ app_id: '360', event_name: 'follow', follower: { id: '1' }, timestamp: '154397978274' });
  const expected = createHash('sha256').update('360' + raw + '154397978274' + 'SECRET').digest('hex');

  it('mac = sha256(appId + rawBody + timestamp + oaSecretKey) hex', () => {
    expect(signEvent(raw, '360', 'SECRET')).toBe(expected);
    expect(verifySignature(raw, expected, '360', 'SECRET')).toBe(true);
    expect(verifySignature(raw, expected.toUpperCase(), '360', 'SECRET')).toBe(true);
  });

  it('sai secret / app id / header thiếu hoặc sai độ dài → false', () => {
    expect(verifySignature(raw, expected, '360', 'KHAC')).toBe(false);
    expect(verifySignature(raw, expected, '361', 'SECRET')).toBe(false);
    expect(verifySignature(raw, undefined, '360', 'SECRET')).toBe(false);
    expect(verifySignature(raw, 'abc', '360', 'SECRET')).toBe(false);
    expect(verifySignature(raw + ' ', expected, '360', 'SECRET')).toBe(false);
  });
});

describe('parseStudentCodeCommand', () => {
  it('nhận "#HS001", "# hs001 ...", bỏ qua tin thường', () => {
    expect(parseStudentCodeCommand('#HS001')).toBe('HS001');
    expect(parseStudentCodeCommand('  # hs001 Nguyễn Văn A')).toBe('HS001');
    expect(parseStudentCodeCommand('xin chào')).toBeNull();
    expect(parseStudentCodeCommand('#')).toBeNull();
    expect(parseStudentCodeCommand('')).toBeNull();
  });
});

describe('eventUserId', () => {
  it('lấy id từ follower / sender / user_id', () => {
    expect(eventUserId({ follower: { id: 'a' } })).toBe('a');
    expect(eventUserId({ sender: { id: 'b' } })).toBe('b');
    expect(eventUserId({ user_id: 'c' })).toBe('c');
    expect(eventUserId({})).toBe('');
  });
});
