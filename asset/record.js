const loadPost = require("../misc/post_body");
const util = require("../misc/util");
const asset = require("./main");
const mp3Duration = require("mp3-duration");
const ffmpeg = require("ffmpeg-static");
const { spawn } = require("child_process");
const http = require("http");

/**
 * The video editor records OGG, but it can only play MP3 back.
 * @param {Buffer} ogg
 * @returns {Promise<Buffer>}
 */
function toMp3(ogg) {
	return new Promise((resolve, reject) => {
		const proc = spawn(ffmpeg, ["-v", "error", "-i", "pipe:0", "-ar", "44100", "-f", "mp3", "pipe:1"]);
		const out = [];
		const err = [];
		proc.stdout.on("data", (b) => out.push(b));
		proc.stderr.on("data", (b) => err.push(b));
		proc.on("error", reject);
		proc.stdin.on("error", () => {}); // the exit code reports the failure
		proc.on("close", (code) =>
			code === 0 ? resolve(Buffer.concat(out)) : reject(new Error(Buffer.concat(err).toString()))
		);
		proc.stdin.end(ogg);
	});
}

/**
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {import("url").UrlWithParsedQuery} url
 * @returns {boolean}
 */
module.exports = function (req, res, url) {
	if (req.method != "POST" || url.pathname != "/goapi/saveSound/") return;
	loadPost(req, res).then(async ([data, mId]) => {
		try {
			const buffer = await toMp3(Buffer.from(data.bytes || "", "base64"));
			const seconds = await new Promise((resolve, reject) =>
				mp3Duration(buffer, (e, d) => (e ? reject(e) : resolve(d)))
			);
			const id = asset.save(buffer, mId, "voiceover", "mp3");
			res.end(
				`0<response><asset><id>${id}</id><enc_asset_id>${id}</enc_asset_id><type>sound</type><subtype>voiceover</subtype><title>Mic Recording</title><published>0</published><tags></tags><duration>${Math.round(seconds * 1e3)}</duration><downloadtype>progressive</downloadtype><file>${id}</file></asset></response>`
			);
		} catch (e) {
			console.error("Could not save mic recording:", e);
			res.end(1 + util.xmlFail("Unable to save your recording."));
		}
	});
	return true;
};
