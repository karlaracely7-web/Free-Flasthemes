const voices = require("./info").voices;
const querystring = require("querystring");
const brotli = require("brotli/decompress");
const https = require("https");
const zlib = require("zlib");
const md5 = require("js-md5");

const requestTimeout = 20_000;

function requestBuffer(options, body) {
	return new Promise((resolve, reject) => {
		const request = https.request(options, (response) => {
			const chunks = [];
			response.on("data", (chunk) => chunks.push(chunk));
			response.on("error", reject);
			response.on("end", () => {
				const buffer = Buffer.concat(chunks);
				if (response.statusCode < 200 || response.statusCode >= 300) {
					reject(new Error(`TTS provider returned HTTP ${response.statusCode}.`));
					return;
				}
				resolve({ buffer, headers: response.headers });
			});
		});

		request.setTimeout(requestTimeout, () => request.destroy(new Error("TTS provider timed out.")));
		request.on("error", reject);
		if (body) request.write(body);
		request.end();
	});
}

function asUrl(value, base) {
	let result;
	try {
		result = new URL(value, base);
	} catch {
		throw new Error("TTS provider returned an invalid audio URL.");
	}
	if (result.protocol !== "https:") throw new Error("TTS provider returned an insecure audio URL.");
	return result;
}

async function downloadAudio(value, base) {
	const url = asUrl(value, base);
	return (await requestBuffer(url)).buffer;
}

function parseJson(buffer) {
	try {
		return JSON.parse(buffer.toString("utf8"));
	} catch {
		throw new Error("TTS provider returned an invalid response.");
	}
}

function getCookie(headers) {
	const cookies = headers["set-cookie"];
	return Array.isArray(cookies) ? cookies.map((cookie) => cookie.split(";")[0]).join("; ") : "";
}

function decodeResponse(buffer, encoding) {
	switch (encoding) {
		case "br":
			return brotli(buffer);
		case "gzip":
			return zlib.gunzipSync(buffer);
		case "deflate":
			return zlib.inflateSync(buffer);
		default:
			return buffer;
	}
}

module.exports = async function synthesize(voiceName, text) {
	const voice = voices[voiceName];
	if (!voice) throw new Error("Choose a valid text-to-speech voice.");
	if (typeof text !== "string" || !text.trim()) throw new Error("Enter text to convert to speech.");
	if (text.length > 2000) throw new Error("Text-to-speech is limited to 2,000 characters per clip.");

	switch (voice.source) {
		case "nextup": {
			const landing = await requestBuffer("https://nextup.com/ivona/index.html");
			const query = querystring.stringify({
				voice: voice.arg,
				language: `${voice.language}-${voice.country}`,
				text,
			});
			const response = await requestBuffer({
				hostname: "nextup.com",
				path: `/ivona/php/nextup-polly/CreateSpeech/CreateSpeechGet3.php?${query}`,
				headers: { Cookie: getCookie(landing.headers) },
			});
			const location = response.buffer.toString("utf8").trim();
			if (!/^https:\/\//i.test(location)) throw new Error("TTS provider did not return an audio file.");
			return downloadAudio(location);
		}

		case "polly": {
			const response = await requestBuffer(
				{
					hostname: "pollyvoices.com",
					path: "/api/sound/add",
					method: "POST",
					headers: { "Content-Type": "application/x-www-form-urlencoded" },
				},
				querystring.stringify({ text, voice: voice.arg })
			);
			const data = parseJson(response.buffer);
			if (typeof data.file !== "string") throw new Error("TTS provider did not return an audio file.");
			return downloadAudio(data.file, "https://pollyvoices.com/");
		}

		case "cepstral":
		case "cepstralfast": {
			const landing = await requestBuffer("https://www.cepstral.com/en/demos");
			const query = querystring.stringify({
				voice: voice.arg,
				voiceText: text,
				rate: 170,
				pitch: voice.source === "cepstralfast" ? 4.2 : 1,
				sfx: "none",
			});
			const response = await requestBuffer({
				hostname: "www.cepstral.com",
				path: `/demos/createAudio.php?${query}`,
				headers: { Cookie: getCookie(landing.headers) },
			});
			const data = parseJson(response.buffer);
			if (typeof data.mp3_loc !== "string") throw new Error("TTS provider did not return an audio file.");
			return downloadAudio(data.mp3_loc, "https://www.cepstral.com/");
		}

		case "vocalware": {
			if (!Array.isArray(voice.arg) || voice.arg.length !== 3) {
				throw new Error("The selected TTS voice is not configured correctly.");
			}
			const [eid, lid, vid] = voice.arg;
			const checksum = md5(`${eid}${lid}${vid}${text}1mp35883747uetivb9tb8108wfj`);
			const query = querystring.stringify({
				EID: eid,
				LID: lid,
				VID: vid,
				TXT: text,
				EXT: "mp3",
				IS_UTF8: 1,
				ACC: 5883747,
				cache_flag: 3,
				CS: checksum,
			});
			return (
				await requestBuffer({
					hostname: "cache-a.oddcast.com",
					path: `/tts/gen.php?${query}`,
					headers: {
						Referer: "https://www.oddcast.com/",
						Origin: "https://www.oddcast.com/",
						"User-Agent":
							"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/75.0.3770.100 Safari/537.36",
					},
				})
			).buffer;
		}

		case "watson": {
			const query = querystring.stringify({
				text,
				voice: voice.arg,
				download: true,
				accept: "audio/mp3",
			});
			return (
				await requestBuffer({
					hostname: "text-to-speech-demo.ng.bluemix.net",
					path: `/api/v1/synthesize?${query}`,
				})
			).buffer;
		}

		case "readloud": {
			const response = await requestBuffer(
				{
					hostname: "gonutts.net",
					path: voice.arg,
					method: "POST",
					headers: { "Content-Type": "application/x-www-form-urlencoded" },
				},
				querystring.stringify({
					but1: text,
					butS: 0,
					butP: 0,
					butPauses: 0,
					but: "Submit",
				})
			);
			const match = response.buffer.toString("utf8").match(/(?:src=["'])?((?:\/|https?:\/\/[^"' ]+)tmp\/[^"' ]+\.mp3)/i);
			if (!match) throw new Error("TTS provider did not return an audio file.");
			return downloadAudio(match[1], "https://gonutts.net/");
		}

		case "svox": {
			if (!process.env.SVOX_API_KEY) throw new Error("SVOX is unavailable because its API key is not configured.");
			const query = querystring.stringify({
				apikey: process.env.SVOX_API_KEY,
				action: "convert",
				format: "mp3",
				voice: voice.arg,
				speed: 0,
				text,
				version: "0.2.99",
			});
			return (
				await requestBuffer({
					hostname: "api.ispeech.org",
					path: `/api/rest?${query}`,
				})
			).buffer;
		}

		case "fishaudio": {
			if (!process.env.FISH_AUDIO_API_KEY) {
				throw new Error("This voice needs FISH_AUDIO_API_KEY, which is not configured.");
			}
			return (
				await requestBuffer(
					{
						hostname: "api.fish.audio",
						path: "/v1/tts",
						method: "POST",
						headers: {
							Authorization: `Bearer ${process.env.FISH_AUDIO_API_KEY}`,
							"Content-Type": "application/json",
							model: "s3-pro-free",
						},
					},
					JSON.stringify({ text, reference_id: voice.arg, format: "mp3" })
				)
			).buffer;
		}

		case "cereproc": {
			const escapeXml = (value) =>
				value.replace(/[<>&'"]/g, (character) => {
					switch (character) {
						case "<":
							return "&lt;";
						case ">":
							return "&gt;";
						case "&":
							return "&amp;";
						case "'":
							return "&apos;";
						default:
							return "&quot;";
					}
				});
			const response = await requestBuffer(
				{
					hostname: "www.cereproc.com",
					path: "/themes/benchpress/livedemo.php",
					method: "POST",
					headers: {
						"content-type": "text/xml",
						"accept-encoding": "br",
						origin: "https://www.cereproc.com",
						referer: "https://www.cereproc.com/en/products/voices",
						"x-requested-with": "XMLHttpRequest",
						cookie: "Drupal.visitor.liveDemo=666",
					},
				},
				`<speakExtended key='666'><voice>${escapeXml(voice.arg)}</voice><text>${escapeXml(text)}</text><audioFormat>mp3</audioFormat></speakExtended>`
			);
			const xml = decodeResponse(response.buffer, response.headers["content-encoding"]).toString("utf8");
			const match = xml.match(/https:\/\/cerevoice\.s3\.amazonaws\.com\/[^"'<>\\s]+\.mp3/);
			if (!match) throw new Error("TTS provider did not return an audio file.");
			return downloadAudio(match[0]);
		}

		default:
			throw new Error("The selected TTS voice provider is not supported.");
	}
};
