(function () {
	const storageKey = "flashthemes.wallpaper";
	const imagePath = /^\/media\/files\/[a-f0-9]{24}\.(png|jpe?g|gif|webp)$/i;

	function applyWallpaper(url) {
		if (!url) {
			document.body.style.backgroundImage = "";
			document.body.style.backgroundSize = "";
			document.body.style.backgroundPosition = "";
			document.body.style.backgroundAttachment = "";
			return;
		}

		const parsed = new URL(url, window.location.origin);
		if (parsed.origin !== window.location.origin || !imagePath.test(parsed.pathname)) {
			throw new Error("The saved wallpaper is not a supported uploaded image.");
		}
		document.body.style.backgroundImage = `url(${JSON.stringify(parsed.href)})`;
		document.body.style.backgroundSize = "cover";
		document.body.style.backgroundPosition = "center";
		document.body.style.backgroundAttachment = "fixed";
	}

	window.setWallpaper = function (url) {
		try {
			applyWallpaper(url);
			window.localStorage.setItem(storageKey, url);
			return true;
		} catch (error) {
			console.error("Unable to set the wallpaper:", error);
			return false;
		}
	};

	window.clearWallpaper = function () {
		try {
			window.localStorage.removeItem(storageKey);
			applyWallpaper("");
			return true;
		} catch (error) {
			console.error("Unable to clear the wallpaper:", error);
			return false;
		}
	};

	try {
		applyWallpaper(window.localStorage.getItem(storageKey));
	} catch (error) {
		console.error("Unable to load the saved wallpaper:", error);
	}
})();
