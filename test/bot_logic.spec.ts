import { describe, it, expect } from 'vitest';
import { normalizeText, repairLinks, convertToFixupX, convertToCunnyX } from '../src/index';

describe('Bot Logic', () => {
    describe('normalizeText', () => {
        it('normalizes full-width characters', () => {
            expect(normalizeText('ｈｅｌｌｏ')).toBe('hello');
        });
    });

    describe('repairLinks', () => {
        it('fixes Twitter/X links', () => {
            expect(repairLinks('https://x.com/user/status/123')).toBe('https://vxtwitter.com/user/status/123');
            expect(repairLinks('https://twitter.com/user/status/123')).toBe('https://vxtwitter.com/user/status/123');
        });

        it('fixes protocol spaces', () => {
            const cases = [
                'http s://example.com',
                'https :/ /example.com',
                'h ttps://example.com',
                'ht tps://example.com',
                'htt ps://example.com',
                'https ://example.com'
            ];
            cases.forEach(c => {
                expect(repairLinks(c)).toBe('https://example.com');
            });
            expect(repairLinks('h ttp://example.com')).toBe('http://example.com');
        });

        it('fixes incomplete protocols', () => {
            expect(repairLinks('http example.com')).toBe('http://example.com');
            expect(repairLinks('https google.com')).toBe('https://google.com');
            expect(repairLinks('://twitter.com')).toBe('https://vxtwitter.com');
            expect(repairLinks('//pixiv.net')).toBe('https://pixiv.net');
            expect(repairLinks('h ttp s google.com')).toBe('https://google.com');
        });

        it('does not fix protocol-like strings that are not followed by a domain', () => {
             // If there's no domain-like structure after, it shouldn't aggressively fix it
             expect(repairLinks('http just some text')).toBe('http just some text');
             expect(repairLinks('://')).toBe('://');
        });

        it('fixes Pixiv links', () => {
             // Note: current regex for pixiv is specific to artworks and newline
             const text = 'https://pixiv.net/\nartworks/123';
             expect(repairLinks(text)).toBe('https://pixiv.net/artworks/123');
        });

        it('fixes Discord links', () => {
            expect(repairLinks('discord . gg/invite')).toBe('https://discord.gg/invite');
        });
        
        it('converts handles to twitter links', () => {
            expect(repairLinks('@elonmusk')).toBe('https://twitter.com/elonmusk');
        });

        it('fixes domain-less X/Twitter status references', () => {
            expect(repairLinks('(X) /elonmusk/status/123')).toBe('https://vxtwitter.com/elonmusk/status/123');
            expect(repairLinks('(X) elonmusk/status/123')).toBe('https://vxtwitter.com/elonmusk/status/123');
            expect(repairLinks('(x) elonmusk/status/123')).toBe('https://vxtwitter.com/elonmusk/status/123');
            expect(repairLinks('elonmusk/status/123')).toBe('https://vxtwitter.com/elonmusk/status/123');
        });

        it('does not re-mangle an already-complete status URL', () => {
            expect(repairLinks('https://twitter.com/user/status/123')).toBe('https://vxtwitter.com/user/status/123');
        });

        it('does not swallow trailing punctuation into a domain-less status reference', () => {
            expect(repairLinks('(X) elonmusk/status/123)')).toBe('https://vxtwitter.com/elonmusk/status/123)');
        });

        it('does not treat a hyphenated slug as a domain-less status reference', () => {
            expect(repairLinks('feature-branch/status/123')).toBe('feature-branch/status/123');
        });

        it('lets the @handle converter own an @mention status reference', () => {
            expect(repairLinks('@elonmusk/status/123')).toBe('https://twitter.com/elonmusk/status/123');
        });
    });

    describe('convertToFixupX', () => {
        it('converts to fixupx', () => {
             expect(convertToFixupX('https://x.com/user')).toBe('https://fixupx.com/user');
        });

        it('handles protocol spaces in fixupx', () => {
             expect(convertToFixupX('h ttps://x.com/user')).toBe('https://fixupx.com/user');
        });

        it('fixes domain-less X/Twitter status references', () => {
            expect(convertToFixupX('(X) /elonmusk/status/123')).toBe('https://fixupx.com/elonmusk/status/123');
            expect(convertToFixupX('(X) elonmusk/status/123')).toBe('https://fixupx.com/elonmusk/status/123');
            expect(convertToFixupX('(x) elonmusk/status/123')).toBe('https://fixupx.com/elonmusk/status/123');
            expect(convertToFixupX('elonmusk/status/123')).toBe('https://fixupx.com/elonmusk/status/123');
        });

        it('does not re-mangle an already-complete status URL', () => {
            expect(convertToFixupX('https://twitter.com/user/status/123')).toBe('https://fixupx.com/user/status/123');
        });
    });

    describe('convertToCunnyX', () => {
        it('converts to cunnyx', () => {
            expect(convertToCunnyX('https://x.com/user')).toBe('https://cunnyx.com/user');
            expect(convertToCunnyX('https://twitter.com/user/status/123')).toBe('https://cunnyx.com/user/status/123');
        });

        it('handles protocol spaces and domain-less X/Twitter status references', () => {
            expect(convertToCunnyX('h ttps://x.com/user')).toBe('https://cunnyx.com/user');
            expect(convertToCunnyX('(X) /elonmusk/status/123')).toBe('https://cunnyx.com/elonmusk/status/123');
            expect(convertToCunnyX('(X) elonmusk/status/123')).toBe('https://cunnyx.com/elonmusk/status/123');
            expect(convertToCunnyX('(x) elonmusk/status/123')).toBe('https://cunnyx.com/elonmusk/status/123');
            expect(convertToCunnyX('elonmusk/status/123')).toBe('https://cunnyx.com/elonmusk/status/123');
        });

        it('strips tracking params while keeping functional query params and normalizes full-width text', () => {
            expect(convertToCunnyX('https://x.com/user/status/123?s=20&t=abc')).toBe('https://cunnyx.com/user/status/123');
            expect(convertToCunnyX('https://x.com/user/status/123?s=20&lang=ja&t=abc')).toBe('https://cunnyx.com/user/status/123?lang=ja');
            expect(convertToCunnyX('ｈｔｔｐｓ：／／ｘ．ｃｏｍ／ｕｓｅｒ／ｓｔａｔｕｓ／１２３')).toBe('https://cunnyx.com/user/status/123');
        });
    });

    describe('edge cases and parity', () => {
        it('handles consecutive and spaced dots identically', () => {
            expect(repairLinks('a . b . c')).toBe('a.b . c');
            expect(repairLinks('a.b . c')).toBe('a.b . c');
            expect(repairLinks('a . b c . d')).toBe('a.b c.d');
            expect(repairLinks('a..b')).toBe('a..b');
            expect(repairLinks('( . )')).toBe('.');
            expect(repairLinks('( ( . ) )')).toBe('( . )');
            expect(repairLinks('( com )')).toBe('com');
        });

        it('handles protocol backtracking and obfuscation edge cases', () => {
            expect(repairLinks('http s.com')).toBe('http://s.com');
            expect(repairLinks('http:s://example.com')).toBe('http:s https://example.com');
            expect(repairLinks('http://..com')).toBe('http://..com');
            expect(repairLinks('http://.a.com')).toBe('http://a.com');
            expect(repairLinks('http://(foo).com')).toBe('http://foo).com');
            expect(repairLinks('http:// สวัสดี example.com')).toBe('http://example.com');
            expect(repairLinks('HTTP : // example.com')).toBe('http://example.com');
            expect(repairLinks('///example.com')).toBe('https://example.com');
            expect(repairLinks(':///example.com')).toBe('https://example.com');
        });

        it('handles clean X/Twitter URLs with query strings and tricky domains', () => {
            expect(repairLinks('https://x.com/user/status/123?s=20&t=abc')).toBe('https://vxtwitter.com/user/status/123');
            expect(convertToFixupX('https://x.com/user/status/123?s=20&t=abc')).toBe('https://fixupx.com/user/status/123');
            expect(repairLinks('https://x.com/user/status/123?s=20&lang=ja&t=abc')).toBe('https://vxtwitter.com/user/status/123?lang=ja');
            expect(convertToFixupX('https://x.com/user/status/123?s=20&lang=ja&t=abc')).toBe('https://fixupx.com/user/status/123?lang=ja');
            expect(repairLinks('https://x.com/?a=1&b=user/status/123')).toBe('https://vxtwitter.com/?a=1&b=https://vxtwitter.com/user/status/123');
            expect(convertToFixupX('https://x.com/?a=1&b=user/status/123')).toBe('https://fixupx.com/?a=1&b=https://fixupx.com/user/status/123');
            expect(repairLinks('X.COM/user')).toBe('X.COM/user');
            expect(convertToFixupX('X.COM/user')).toBe('X.COM/user');
            expect(repairLinks('https://vxtwitter.com/user/status/123')).toBe('https://vxhttps://vxtwitter.com/user/status/123');
            expect(repairLinks('https://myx.com/foo')).toBe('https://myhttps://vxtwitter.com/foo');
        });

        it('handles domain-less X status edge cases', () => {
            expect(repairLinks('foo(X) /user/status/123')).toBe('foo(X)  https://vxtwitter.com/user/status/123');
            expect(convertToFixupX('foo(X) /user/status/123')).toBe('foo(X) https://fixupx.com/user/status/123');
            expect(repairLinks('foo(X)user/status/123')).toBe('foo(X) https://vxtwitter.com/user/status/123');
            expect(convertToFixupX('foo(X)user/status/123')).toBe('foo(X)https://fixupx.com/user/status/123');
            expect(repairLinks('(X) //user/status/123')).toBe('(X) //user/status/123');
            expect(convertToFixupX('(X) //user/status/123')).toBe('');
            expect(repairLinks('(X)/user/status/123')).toBe('https://vxtwitter.com/user/status/123');
            expect(repairLinks('(X) /user/status/123/status/456')).toBe('https://vxtwitter.com/user/status/123/status/456');
        });

        it('handles label and handle interactions', () => {
            expect(repairLinks('httpArtist:://foo')).toBe('http://foo');
            expect(repairLinks('httpCr.://foo')).toBe('http://foo');
            expect(repairLinks('@discord.gg')).toBe('https://twitter.com/https://discord.gg');
            expect(repairLinks('@Cr.foo')).toBe('https://twitter.com/foo');
            expect(repairLinks('Cr.Artist:x.com')).toBe('https://vxtwitter.com');
            expect(convertToFixupX('Cr.Artist:x.com')).toBe('Cr.Artist:https://fixupx.com');
            expect(repairLinks('https://x.com/1Artist:')).toBe('https://vxtwitter.com/1');
            expect(convertToFixupX('https://x.com/1Artist:')).toBe('https://fixupx.com/1Artist:');
        });

        it('handles Unicode and Thai NFKC edge cases', () => {
            expect(repairLinks('ทำคำถาม')).toBe('ทําคําถาม');
            expect(repairLinks('กุ่')).toBe('กุ่');
            expect(repairLinks('ｈｔｔｐｓ：／／ｘ．ｃｏｍ／ｕｓｅｒ／ｓｔａｔｕｓ／１２３')).toBe('https://vxtwitter.com/user/status/123');
            expect(convertToFixupX('ｈｔｔｐｓ：／／ｘ．ｃｏｍ／ｕｓｅｒ／ｓｔａｔｕｓ／１２３')).toBe('https://fixupx.com/user/status/123');
            expect(repairLinks('a\u00A0.\u00A0b')).toBe('a.b');
            expect(repairLinks('http://foo\u2024com')).toBe('http://foo.com');
        });

        it('handles pathological ReDoS-like inputs quickly', () => {
            const dotsInput = 'http://' + '.'.repeat(5000) + ' end';
            const thaiInput = 'http://' + 'สวัสดี'.repeat(2000) + ' end';
            const expectedDots = 'http://' + '.'.repeat(5000) + '  end';
            const expectedThai = 'http://' + 'สวัสดี'.repeat(2000) + '  end';

            const t0 = performance.now();
            expect(repairLinks(dotsInput)).toBe(expectedDots);
            expect(convertToFixupX(dotsInput)).toBe('');
            expect(repairLinks(thaiInput)).toBe(expectedThai);
            expect(convertToFixupX(thaiInput)).toBe('');
            const elapsedMs = performance.now() - t0;

            expect(elapsedMs).toBeLessThan(50);
        });
    });
});

