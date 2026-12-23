const assert = require("node:assert/strict");
const test = require("node:test");
const vm = require("node:vm");
const { parse } = require("node:url");
const page = require("../static/page");

function render(path, method = "GET") {
	const headers = {};
	let html;
	const handled = page(
		{ method },
		{ setHeader: (name, value) => { headers[name] = value; }, end: (value) => { html = value; } },
		parse(path, true)
	);
	return { handled, headers, html };
}

function decodeAttribute(value) {
	return value.replace(/&(quot|amp|lt|gt);/g, (_, entity) => ({
		quot: '"', amp: "&", lt: "<", gt: ">",
	})[entity]);
}

function flashParam(html) {
	const match = html.match(/<param name="flashvars" value="([^"]*)">/);
	assert.ok(match, "flashvars must remain a single quoted attribute");
	return new URLSearchParams(decodeAttribute(match[1]));
}

const payload = '</script><script>alert(1)</script>" & < > \' \u2028\u2029';
for (const [path, title] of [
	["/player", "Player"],
	["/cc", "Character Creator"],
	["/cc_browser", "CC Browser"],
	["/go_full", "Video Editor"],
]) {
	test(`${path} safely embeds query values without changing Flash values`, () => {
		const { handled, headers, html } = render(
			`${path}?movieId=m-test&x=${encodeURIComponent(payload)}&repeat=one&repeat=two&empty=`
		);
		assert.equal(handled, true);
		assert.equal(headers["Content-Type"], "text/html; charset=UTF-8");
		assert.equal(html.includes(payload), false);
		assert.equal(html.includes("</script><script>alert(1)</script>"), false);
		const script = html.match(/^<script>([\s\S]*?)<\/script>/)[1];
		assert.doesNotMatch(script, /[<>&\u2028\u2029]/);
		for (const escaped of ["\\u003c", "\\u003e", "\\u0026", "\\u2028", "\\u2029"]) {
			assert.ok(script.includes(escaped), `missing ${escaped}`);
		}
		const context = { document: {} };
		vm.runInNewContext(script, context);
		assert.equal(context.document.title, title);
		assert.equal(context.flashvars.x, payload);
		assert.deepEqual(Array.from(context.flashvars.repeat), ["one", "two"]);
		assert.equal(context.flashvars.empty, "");
		assert.equal(context.flashvars.movieId, "m-test");
		assert.equal(context.flashvars.apiserver, "/");
		const params = flashParam(html);
		assert.equal(params.get("x"), payload);
		assert.equal(params.get("repeat"), "one,two");
		assert.equal(params.get("empty"), "");
		assert.equal(params.get("movieId"), "m-test");
		assert.equal(params.get("apiserver"), "/");
	});
}

test("Flash parameter encoding preserves entities, punctuation and query keys", () => {
	const key = 'a"&<';
	const value = '&quot; &amp; + % = / ? " < >';
	const { html } = render(`/cc?${encodeURIComponent(key)}=${encodeURIComponent(value)}`);
	assert.equal(flashParam(html).get(key), value);
	assert.equal(flashParam(html).has("original_asset_id"), false, "null values stay omitted");
	const param = html.match(/<param name="flashvars" value="([^"]*)">/)[1];
	assert.ok(param.includes("&amp;"), "query separators must be HTML-escaped");
	assert.doesNotMatch(param, /[<>"]/);
});

test("object attributes and scalar param values use HTML escaping", (t) => {
	const original = process.env.SWF_URL;
	t.after(() => {
		if (original === undefined) delete process.env.SWF_URL;
		else process.env.SWF_URL = original;
	});
	process.env.SWF_URL = 'https://example.test/" onload="alert(1)&quot;&<>';
	const { html } = render("/cc");
	const expected = `${process.env.SWF_URL}/cc.swf`;
	const data = html.match(/ data="([^"]*)"/)[1];
	const movie = html.match(/<param name="movie" value="([^"]*)">/)[1];
	for (const attr of [data, movie]) {
		assert.equal(decodeAttribute(attr), expected);
		assert.doesNotMatch(attr, /[<>"]/);
		assert.ok(attr.includes("&quot;"));
		assert.ok(attr.includes("&amp;"));
	}
	assert.equal(html.includes('" onload="'), false);
});

test("unhandled methods and paths are unchanged", () => {
	assert.deepEqual(render("/player", "POST"), { handled: undefined, headers: {}, html: undefined });
	assert.deepEqual(render("/not-a-page"), { handled: undefined, headers: {}, html: undefined });
});
