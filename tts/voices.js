const info = require("./info");
const http = require("http");
const voicesByLanguage = {};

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

Object.entries(info.voices)
	.filter(([, voice]) => voice.source !== "svox" || Boolean(process.env.SVOX_API_KEY))
	.forEach(([id, voice]) => {
		const language = voice.language;
		voicesByLanguage[language] = voicesByLanguage[language] || [];
		voicesByLanguage[language].push(
			`<voice id="${escapeXml(id)}" desc="${escapeXml(voice.desc)}" sex="${escapeXml(voice.gender)}" demo-url="" country="${escapeXml(voice.country)}" plus="N"/>`
		);
	});

const xml = `${process.env.XML_HEADER}<voices>${Object.keys(voicesByLanguage)
	.sort()
	.map((language) => {
		const label = info.languages[language] || language;
		return `<language id="${escapeXml(language)}" desc="${escapeXml(label)}">${voicesByLanguage[
			language
		].join("")}</language>`;
	})
	.join("")}</voices>`;

/**
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {import("url").UrlWithParsedQuery} url
 * @returns {boolean}
 */
module.exports = function (req, res, url) {
	if (req.method !== "POST" || url.pathname !== "/goapi/getTextToSpeechVoices/") return;
	res.setHeader("Content-Type", "text/xml; charset=UTF-8");
	res.end(xml);
	return true;
};
