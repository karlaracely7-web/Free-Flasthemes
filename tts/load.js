const loadPost = require("../misc/post_body");
const mp3Duration = require("mp3-duration");
const voices = require("./info").voices;
const asset = require("../asset/main");
const util = require("../misc/util");
const tts = require("./main");
const http = require("http");

function escapeXml(value) {
	return String(value).replace(/[<>&'"]/g, (character) => {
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
}

function getDuration(buffer) {
	return new Promise((resolve, reject) => {
		mp3Duration(buffer, (error, duration) => {
			if (error) reject(error);
			else resolve(duration);
		});
	});
}

function sendError(res, error) {
	const message = error instanceof Error ? error.message : "Unable to generate speech.";
	console.error("Text-to-speech request failed:", error);
	res.setHeader("Content-Type", "text/xml; charset=UTF-8");
	res.end(`1${util.xmlFail(escapeXml(message))}`);
}

/**
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {import("url").UrlWithParsedQuery} url
 * @returns {boolean}
 */
module.exports = function (req, res, url) {
	if (req.method !== "POST" || url.pathname !== "/goapi/convertTextToSoundAsset/") return;

	loadPost(req, res)
		.then(async ([data, movieId]) => {
			if (!data.voice || !voices[data.voice]) throw new Error("Choose a valid text-to-speech voice.");
			if (typeof data.text !== "string" || !data.text.trim()) throw new Error("Enter text to convert to speech.");
			if (data.text.length > 2000) throw new Error("Text-to-speech is limited to 2,000 characters per clip.");
			if (typeof movieId !== "string" || !/^[a-z]-\d+$/i.test(movieId)) {
				throw new Error("The video ID is missing or invalid. Save the video and try again.");
			}

			const buffer = await tts(data.voice, data.text);
			if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
				throw new Error("The TTS provider returned an empty audio clip.");
			}

			const duration = await getDuration(buffer);
			const durationMs = Math.round(duration * 1000);
			if (!Number.isFinite(durationMs) || durationMs <= 0) {
				throw new Error("The TTS provider returned an invalid MP3 clip.");
			}

			const id = asset.save(buffer, movieId, "tts", "mp3");
			if (typeof id !== "string" || !id) throw new Error("Unable to save the generated audio clip.");

			const title = `[${voices[data.voice].desc}] ${data.text}`;
			res.setHeader("Content-Type", "text/xml; charset=UTF-8");
			res.end(
				`0<response><asset><id>${escapeXml(id)}</id><enc_asset_id>${escapeXml(id)}</enc_asset_id><type>sound</type><subtype>tts</subtype><title>${escapeXml(title)}</title><published>0</published><tags></tags><duration>${durationMs}</duration><downloadtype>progressive</downloadtype><file>${escapeXml(id)}</file></asset></response>`
			);
		})
		.catch((error) => sendError(res, error));
	return true;
};
