import { describe, expect, it } from 'vitest';
import { convertToCunnyX, convertToFixupX, repairLinks, stripTrackingParams } from '../src/index';
import { stripTrackingParamsInText } from '../src/tracking';

describe('Tracking Parameter Stripping', () => {
	describe('global tracking parameters', () => {
		it('strips common ad, analytics, and social tracking params case-insensitively', () => {
			const input =
				'https://news.example.com/article?id=42&UTM_SOURCE=tg&utm_medium=social&utm_campaign=launch&mtm_kwd=x&pk_source=y&hsa_acc=1&fbclid=fb123&gclid=gc123&gclsrc=aw.ds&dclid=dc1&gbraid=gb1&wbraid=wb1&gad_source=1&gad_campaignid=99&srsltid=sr1&_ga=1.2&_gl=3.4&msclkid=ms1&yclid=yc1&twclid=tw1&ttclid=tt1&li_fat_id=li1&mc_cid=mc1&mc_eid=me1&mkt_tok=mk1&ref_src=rs&ref_url=ru#section';
			expect(stripTrackingParams(input)).toBe('https://news.example.com/article?id=42#section');
		});

		it('drops the question mark when only tracking params remain while preserving fragments', () => {
			expect(stripTrackingParams('https://example.com/a?utm_source=x#top')).toBe('https://example.com/a#top');
			expect(stripTrackingParams('https://example.com/a?fbclid=xyz')).toBe('https://example.com/a');
		});

		it('returns untouched URLs verbatim without re-encoding', () => {
			const encoded = 'https://example.com/search?q=hello%20world+foo&next=https://other.example/a:b';
			expect(stripTrackingParams(encoded)).toBe(encoded);

			const withRemoved = 'https://example.com/search?q=hello%20world+foo&utm_source=x&next=https://other.example/a:b';
			expect(stripTrackingParams(withRemoved)).toBe(encoded);
		});

		it('does not strip params after a fragment identifier', () => {
			const url = 'https://example.com/page#section?utm_source=foo';
			expect(stripTrackingParams(url)).toBe(url);
		});

		it('handles IPv6 hosts and userinfo/ports for global tracking params', () => {
			expect(stripTrackingParams('https://[::1]:8080/path?keep=1&utm_source=test')).toBe('https://[::1]:8080/path?keep=1');
			expect(stripTrackingParams('https://user@m.youtube.com:443/watch?v=abc&si=xyz')).toBe('https://user@m.youtube.com:443/watch?v=abc');
		});

		it('never strips domain-scoped params like s, t, si, r, ref on unrelated sites', () => {
			const url = 'https://example.com/search?s=hello&t=123&si=5&r=abc&ref=home';
			expect(stripTrackingParams(url)).toBe(url);
		});
	});

	describe('domain-scoped rules', () => {
		it('cleans X / Twitter / vxtwitter / fixupx tracking params while keeping q, f, and lang', () => {
			expect(stripTrackingParams('https://x.com/user/status/123?s=20&t=abc&cxt=1&cn=2&ref_src=twsrc&ref_url=https://a.com')).toBe(
				'https://x.com/user/status/123'
			);
			expect(stripTrackingParams('https://mobile.twitter.com/search?q=art&f=live&lang=ja&s=09&t=xyz')).toBe(
				'https://mobile.twitter.com/search?q=art&f=live&lang=ja'
			);
			expect(stripTrackingParams('https://vxtwitter.com/u/status/1?s=46&t=zzz')).toBe('https://vxtwitter.com/u/status/1');
			expect(stripTrackingParams('https://fixupx.com/u/status/1?s=46&t=zzz')).toBe('https://fixupx.com/u/status/1');
			expect(stripTrackingParams('https://fxtwitter.com/u/status/1?s=20&t=zzz')).toBe('https://fxtwitter.com/u/status/1');
			expect(stripTrackingParams('https://fixvx.com/u/status/1?s=20&t=zzz')).toBe('https://fixvx.com/u/status/1');
			expect(stripTrackingParams('https://twittpr.com/u/status/1?s=20&t=zzz')).toBe('https://twittpr.com/u/status/1');
		});

		it('cleans YouTube tracking params while preserving v, t, list, index, start, end, and search_query', () => {
			expect(stripTrackingParams('https://youtu.be/dQw4w9WgXcQ?si=share123&t=42')).toBe('https://youtu.be/dQw4w9WgXcQ?t=42');
			expect(stripTrackingParams('https://www.youtube.com/watch?v=abc123&list=PL1&index=3&si=xyz&feature=youtu.be&pp=ygU&t=90')).toBe(
				'https://www.youtube.com/watch?v=abc123&list=PL1&index=3&t=90'
			);
			expect(stripTrackingParams('https://www.youtube.com/results?search_query=lofi&pp=qAM%3D')).toBe(
				'https://www.youtube.com/results?search_query=lofi'
			);
			expect(stripTrackingParams('https://www.youtube-nocookie.com/embed/abc?start=10&end=20&si=nope')).toBe(
				'https://www.youtube-nocookie.com/embed/abc?start=10&end=20'
			);
		});

		it('cleans Instagram tracking params while preserving img_index', () => {
			expect(stripTrackingParams('https://www.instagram.com/p/ABC123/?igsh=xyz&igshid=old&img_index=2&utm_source=ig_web_copy_link')).toBe(
				'https://www.instagram.com/p/ABC123/?img_index=2'
			);
		});

		it('cleans Threads tracking params', () => {
			expect(stripTrackingParams('https://www.threads.net/@user/post/123?xmt=abc&slof=1')).toBe(
				'https://www.threads.net/@user/post/123'
			);
			expect(stripTrackingParams('https://www.threads.com/@user/post/123?xmt=abc&slof=1')).toBe(
				'https://www.threads.com/@user/post/123'
			);
		});

		it('cleans TikTok tracking params', () => {
			expect(
				stripTrackingParams(
					'https://www.tiktok.com/@creator/video/123?_t=8abc&_r=1&is_from_webapp=1&sender_device=pc&web_id=99&sharer_id=12&share_app_id=1233&sec_uid=MS4&tt_from=copy&enter_from=h5&enter_method=click'
				)
			).toBe('https://www.tiktok.com/@creator/video/123');
			expect(stripTrackingParams('https://vxtiktok.com/@creator/video/123?_t=1&_r=1')).toBe(
				'https://vxtiktok.com/@creator/video/123'
			);
		});

		it('cleans Facebook tracking params (including __cft__ variants) while preserving post/video IDs', () => {
			expect(
				stripTrackingParams(
					'https://www.facebook.com/watch/?v=12345&mibextid=ZbWKwL&rdid=abc&__cft__[0]=AZX&__cft__%5B0%5D=AZY&__tn__=%2CO%2CP-R&ref=share&fref=ts&hc_ref=AR'
				)
			).toBe('https://www.facebook.com/watch/?v=12345');
			expect(
				stripTrackingParams(
					'https://m.facebook.com/permalink.php?story_fbid=111&id=222&fbid=333&set=a.4&comment_id=5&reply_comment_id=6&notif_id=7&notif_t=like&ref_notif_type=notif'
				)
			).toBe('https://m.facebook.com/permalink.php?story_fbid=111&id=222&fbid=333&set=a.4&comment_id=5&reply_comment_id=6');
		});

		it('cleans Reddit tracking params while preserving context, sort, t, and q', () => {
			expect(stripTrackingParams('https://www.reddit.com/r/pics/comments/abc/title/?rdt=12345&share_id=xyz&ref=share&context=3&sort=top&t=week')).toBe(
				'https://www.reddit.com/r/pics/comments/abc/title/?context=3&sort=top&t=week'
			);
			expect(stripTrackingParams('https://rxddit.com/r/art/s/xyz?rdt=1&share_id=2')).toBe('https://rxddit.com/r/art/s/xyz');
		});

		it('cleans Spotify and SoundCloud tracking params while preserving SoundCloud in param', () => {
			expect(stripTrackingParams('https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC?si=abc123&context=spotify:album:1&nd=1&pt=2&pi=3')).toBe(
				'https://open.spotify.com/track/4uLU6hMCjMI75M1A2tKUQC'
			);
			expect(stripTrackingParams('https://soundcloud.com/artist/track?si=abc&ref=clipboard&in=artist/sets/album')).toBe(
				'https://soundcloud.com/artist/track?in=artist/sets/album'
			);
		});

		it('cleans Pixiv tracking params while preserving mode and illust_id', () => {
			expect(stripTrackingParams('https://www.pixiv.net/member_illust.php?mode=medium&illust_id=12345&ref=twitter&utm_source=x')).toBe(
				'https://www.pixiv.net/member_illust.php?mode=medium&illust_id=12345'
			);
			expect(stripTrackingParams('https://phixiv.net/artworks/12345?ref=share')).toBe('https://phixiv.net/artworks/12345');
		});

		it('cleans Bilibili tracking params while preserving p and t', () => {
			expect(stripTrackingParams('https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=35&spm_id_from=333.999&vd_source=abc&share_source=copy_web')).toBe(
				'https://www.bilibili.com/video/BV1xx411c7mD?p=2&t=35'
			);
		});

		it('cleans Shopee and Lazada tracking params while preserving search/product params', () => {
			expect(stripTrackingParams('https://shopee.co.th/search?keyword=keyboard&page=1&sortBy=sales&sp_atk=abc&xptdk=def&uls_trackid=ghi&smtt=1')).toBe(
				'https://shopee.co.th/search?keyword=keyboard&page=1&sortBy=sales'
			);
			expect(stripTrackingParams('https://www.shopee.co.th/item?shopid=11&itemid=22&mmp_pid=an_123&af_siteid=x')).toBe(
				'https://www.shopee.co.th/item?shopid=11&itemid=22'
			);
			expect(stripTrackingParams('https://www.lazada.co.th/catalog/?q=mouse&page=2&sort=priceasc&spm=a2o4m&clickTrackInfo=xyz&pvid=123&scm=456&laz_share_info=789')).toBe(
				'https://www.lazada.co.th/catalog/?q=mouse&page=2&sort=priceasc'
			);
		});

		it('cleans Amazon, LinkedIn, and Substack tracking params', () => {
			expect(
				stripTrackingParams(
					'https://www.amazon.co.jp/dp/B00000?k=headphones&th=1&psc=1&qid=123&sr=8-1&sprefix=hp&crid=abc&dib=1&dib_tag=se&ref_=sr_1_1&pd_rd_w=a&pf_rd_p=b'
				)
			).toBe('https://www.amazon.co.jp/dp/B00000?k=headphones&th=1&psc=1');
			expect(
				stripTrackingParams(
					'https://www.linkedin.com/posts/someone_activity-123?trackingId=abc&trk=public_post&trkInfo=x&originalSubdomain=th&lipi=urn&rcm=1'
				)
			).toBe('https://www.linkedin.com/posts/someone_activity-123');
			expect(stripTrackingParams('https://example.substack.com/p/hello?r=abc123&triedRedirect=true&utm_source=email')).toBe(
				'https://example.substack.com/p/hello'
			);
		});
	});

	describe('prose and repair integration', () => {
		it('preserves trailing punctuation and balanced brackets inside prose', () => {
			expect(stripTrackingParamsInText('(https://x.com/u/status/123?s=20&t=abc)')).toBe('(https://x.com/u/status/123)');
			expect(stripTrackingParamsInText('ดูนี่เลย https://x.com/u/status/123?s=20&t=abc.')).toBe('ดูนี่เลย https://x.com/u/status/123.');
			expect(stripTrackingParamsInText('https://example.com/?q=f(x)&utm_source=a')).toBe('https://example.com/?q=f(x)');
			expect(stripTrackingParamsInText('https://example.com/?utm_source=a&q=f(x)')).toBe('https://example.com/?q=f(x)');
		});

		it('cleans tracking params after obfuscated, full-width, and domain-less X repairs', () => {
			expect(stripTrackingParams('https://cunnyx.com/u/status/1?s=20&t=zzz')).toBe('https://cunnyx.com/u/status/1');
			expect(repairLinks('h ttps://x.com/user/status/123?s=20&t=abc')).toBe('https://vxtwitter.com/user/status/123');
			expect(convertToFixupX('h ttps://x.com/user/status/123?s=20&t=abc')).toBe('https://fixupx.com/user/status/123');
			expect(convertToCunnyX('h ttps://x.com/user/status/123?s=20&t=abc')).toBe('https://cunnyx.com/user/status/123');
			expect(repairLinks('ｈｔｔｐｓ：／／ｘ．ｃｏｍ／ｕｓｅｒ／ｓｔａｔｕｓ／１２３？ｓ＝２０＆ｔ＝ａｂｃ')).toBe(
				'https://vxtwitter.com/user/status/123'
			);
			expect(convertToFixupX('ｈｔｔｐｓ：／／ｘ．ｃｏｍ／ｕｓｅｒ／ｓｔａｔｕｓ／１２３？ｓ＝２０＆ｔ＝ａｂｃ')).toBe(
				'https://fixupx.com/user/status/123'
			);
			expect(convertToCunnyX('ｈｔｔｐｓ：／／ｘ．ｃｏｍ／ｕｓｅｒ／ｓｔａｔｕｓ／１２３？ｓ＝２０＆ｔ＝ａｂｃ')).toBe(
				'https://cunnyx.com/user/status/123'
			);
			expect(repairLinks('(X) user/status/123?s=20&t=abc')).toBe('https://vxtwitter.com/user/status/123');
			expect(convertToFixupX('(X) user/status/123?s=20&t=abc')).toBe('https://fixupx.com/user/status/123');
			expect(convertToCunnyX('(X) user/status/123?s=20&t=abc')).toBe('https://cunnyx.com/user/status/123');
		});

		it('strips tracking params on non-X URLs passed through repairLinks', () => {
			expect(repairLinks('ลองดู https://youtu.be/dQw4w9WgXcQ?si=share&t=30 และ https://shopee.co.th/item?sp_atk=1&itemid=99')).toBe(
				'ลองดู  https://youtu.be/dQw4w9WgXcQ?t=30  และ  https://shopee.co.th/item?itemid=99'
			);
			expect(repairLinks('https://youtu.be/dQw4w9WgXcQ?si=share&t=30')).toBe('https://youtu.be/dQw4w9WgXcQ?t=30');
		});
	});
});
