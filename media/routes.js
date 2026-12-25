const formidable = require("formidable");
const media = require("./main");
const http = require("http");
const fs = require("fs");

const maxFileSize = 500 * 1024 * 1024;

/**
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 * @param {import("url").UrlWithParsedQuery} url
 * @returns {boolean}
 */
module.exports = function (req, res, url) {
	if (req.method === "GET" && url.pathname === "/mediaList") {
		res.setHeader("Content-Type", "application/json; charset=UTF-8");
		res.end(JSON.stringify(media.list()));
		return true;
	}

	if (req.method === "GET") {
		const match = url.pathname.match(/^\/media\/files\/([a-f0-9]{24})\.([a-z0-9]+)$/);
		if (!match) return;

		const item = media.get(match[1], match[2]);
		if (!item) {
			res.statusCode = 404;
			res.end();
			return true;
		}

		res.setHeader("Content-Type", item.type.contentType);
		res.setHeader("X-Content-Type-Options", "nosniff");
		if (url.query.download === "1") {
			const filename = item.metadata.name;
			const fallback = filename.replace(/[^\x20-\x7e]|["\\]/g, "_");
			res.setHeader(
				"Content-Disposition",
				`attachment; filename="${fallback}"; filename*=UTF-8''${encodeURIComponent(filename)}`
			);
		}
		fs.createReadStream(item.path).pipe(res);
		return true;
	}

	if (req.method !== "POST" || url.pathname !== "/upload_media") return;

	new formidable.IncomingForm({ maxFileSize }).parse(req, (error, fields, files) => {
		if (error) {
			res.statusCode = error.code === 1009 ? 413 : 400;
			res.end(error.code === 1009 ? "The file is too large (maximum 500 MB)." : "The upload could not be read.");
			return;
		}
		const file = files.import;
		if (!file || !file.path) {
			res.statusCode = 400;
			res.end("Choose an image or video to upload.");
			return;
		}

		try {
			media.save(file);
			res.statusCode = 303;
			res.setHeader("Location", "/html/list/media.html");
			res.end();
		} catch (saveError) {
			if (fs.existsSync(file.path)) fs.unlinkSync(file.path);
			res.statusCode = saveError.message.startsWith("Choose a ") ? 415 : 500;
			res.end(saveError.message.startsWith("Choose a ") ? saveError.message : "The file could not be saved.");
			if (res.statusCode === 500) console.error("Media upload failed:", saveError);
		}
	});
	return true;
};
