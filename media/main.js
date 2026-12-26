const fs = require("fs");
const path = require("path");
const crypto = require("crypto");

const folder = path.resolve(process.env.MEDIA_FOLDER || "./_MEDIA");
const types = {
	png: { contentType: "image/png", kind: "image" },
	jpg: { contentType: "image/jpeg", kind: "image" },
	jpeg: { contentType: "image/jpeg", kind: "image" },
	gif: { contentType: "image/gif", kind: "image" },
	webp: { contentType: "image/webp", kind: "image" },
	mp4: { contentType: "video/mp4", kind: "video" },
	webm: { contentType: "video/webm", kind: "video" },
	ogv: { contentType: "video/ogg", kind: "video" },
	mov: { contentType: "video/quicktime", kind: "video" },
};

function filePath(id, extension) {
	return path.join(folder, `${id}.${extension}`);
}

function safeName(name, extension) {
	const basename = path.basename(String(name || "").replace(/\\/g, "/"));
	const cleaned = basename.replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 120);
	return cleaned || `upload.${extension}`;
}

module.exports = {
	types,
	folder,

	save(file) {
		const extension = path.extname(file.name || "").slice(1).toLowerCase();
		const type = types[extension];
		if (!type) {
			throw new Error("Choose a PNG, JPG, GIF, or WEBP image, or an MP4, WEBM, OGV, or MOV video.");
		}

		const id = crypto.randomBytes(12).toString("hex");
		const destination = filePath(id, extension);
		const metadataPath = filePath(id, "json");
		const metadata = {
			id,
			extension,
			name: safeName(file.name, extension),
			kind: type.kind,
			uploadedAt: new Date().toISOString(),
		};

		// Created on first upload: some hosts mount the app read-only, and startup must not write.
		fs.mkdirSync(folder, { recursive: true });
		fs.copyFileSync(file.path, destination, fs.constants.COPYFILE_EXCL);
		try {
			fs.writeFileSync(metadataPath, JSON.stringify(metadata), { flag: "wx" });
		} catch (error) {
			fs.unlinkSync(destination);
			throw error;
		}
		fs.unlinkSync(file.path);
		return metadata;
	},

	list() {
		if (!fs.existsSync(folder)) return [];
		return fs
			.readdirSync(folder)
			.filter((name) => /^[a-f0-9]{24}\.json$/.test(name))
			.map((name) => {
				const metadata = JSON.parse(fs.readFileSync(path.join(folder, name), "utf8"));
				if (!types[metadata.extension] || !/^[a-f0-9]{24}$/.test(metadata.id)) return null;
				if (!fs.existsSync(filePath(metadata.id, metadata.extension))) return null;
				return {
					...metadata,
					url: `/media/files/${metadata.id}.${metadata.extension}`,
				};
			})
			.filter(Boolean)
			.sort((left, right) => right.uploadedAt.localeCompare(left.uploadedAt));
	},

	get(id, extension) {
		if (!/^[a-f0-9]{24}$/.test(id) || !types[extension]) return null;
		const mediaPath = filePath(id, extension);
		if (!fs.existsSync(mediaPath)) return null;
		const metadataPath = filePath(id, "json");
		if (!fs.existsSync(metadataPath)) return null;
		const metadata = JSON.parse(fs.readFileSync(metadataPath, "utf8"));
		if (metadata.id !== id || metadata.extension !== extension) return null;
		return { path: mediaPath, metadata, type: types[extension] };
	},
};
