const chars = require("../character/main");
const fUtil = require("../misc/file");
const caché = require("./caché");

module.exports = {

	load(mId, aId) {
		return caché.load(mId, aId);
	},
	delete(mId, aId) {
		return caché.delete(mId, aId);
	},
	save(buffer, mId, mode, ext) {
		var suffix;
                switch (mode) { 
                         case "prop": { 
                                 suffix = `-${mode}.${ext}`;
                                 return caché.newProp(buffer, mId, "", suffix); 
                                 break;
                         }
                         case "video": { 
                                 suffix = `-${mode}.${ext}`;
                                 if (mode == "dontimport") {
                                         console.log;
                                 } else {
                                         return caché.newVideo(buffer, mId, "", suffix); 
                                 }
                                 break;
                         }
                         default: {
                                 suffix = `-${mode}.${ext}`;
                                 return caché.newItem(buffer, mId, "", suffix);
                                 break;
                         }
                }
	},
	list(mId, mode) {
		return caché
			.list(mId)
			.map((id) => {
				const dot = id.lastIndexOf(".");
				const dash = id.lastIndexOf("-");
				if (dot < 0 || dash < 0 || dash >= dot) return null;

				const ext = id.slice(dot + 1);
				const name = id.slice(0, dash);
				let fileMode = id.slice(dash + 1, dot);
				let subtype;
				switch (fileMode) {
					case "music":
						fileMode = "sound";
						subtype = "bgmusic";
						break;
					case "voiceover":
						fileMode = "sound";
						subtype = "voiceover";
						break;
					case "soundeffect":
						fileMode = "sound";
						subtype = "soundeffect";
						break;
					case "tts":
						fileMode = "sound";
						subtype = "tts";
						break;
				}
				if (fileMode !== mode) return null;
				return { id, ext, name, mode: fileMode, subtype };
			})
			.filter(Boolean);
	},

	listAll(mId) {
		var ret = [];
		var files = caché.list(mId);
		files.forEach((aId) => {
			var dot = aId.lastIndexOf(".");
			var dash = aId.lastIndexOf("-");
			var name = aId.substr(0, dash);
			var ext = aId.substr(dot + 1);
			var fMode = aId.substr(dash + 1, dot - dash - 1);
			ret.push({ id: aId, ext: ext, name: name, mode: fMode });
		});
		return ret;
	},
	chars(theme) {
		return new Promise(async (res, rej) => {
			switch (theme) {
				case "custom":
					theme = "family";
					break;
				case "action":
				case "animal":
				case "space":
				case "vietnam":
					theme = "cc2";
					break;
			}

			var table = [];
			var ids = fUtil.getValidFileIndicies("char-", ".xml");
			for (const i in ids) {
				var id = `c-${ids[i]}`;
				if (!theme || theme == (await chars.getTheme(id))) {
					table.unshift({ theme: theme, id: id });
				}
			}
			res(table);
		});
	},
};
