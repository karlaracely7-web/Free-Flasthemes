const assert = require("node:assert/strict");
const { spawn } = require("node:child_process");
const { readdir } = require("node:fs/promises");
const http = require("node:http");
const net = require("node:net");
const path = require("node:path");
const { setTimeout: delay } = require("node:timers/promises");
const test = require("node:test");

const root = path.resolve(__dirname, "..");

async function freePort() {
	const server = net.createServer();
	await new Promise((resolve, reject) => {
		server.once("error", reject);
		server.listen(0, "127.0.0.1", resolve);
	});
	const { port } = server.address();
	await new Promise((resolve, reject) => server.close((err) => err ? reject(err) : resolve()));
	return port;
}

function isListening(port) {
	return new Promise((resolve) => {
		const socket = net.connect({ host: "127.0.0.1", port });
		const finish = (ready) => {
			socket.destroy();
			resolve(ready);
		};
		socket.once("connect", () => finish(true));
		socket.once("error", () => finish(false));
		socket.setTimeout(500, () => finish(false));
	});
}

function get(port, pathname) {
	return new Promise((resolve, reject) => {
		const request = http.get({ host: "127.0.0.1", port, path: pathname, agent: false }, (response) => {
			let body = "";
			response.setEncoding("utf8");
			response.on("data", (chunk) => { body += chunk; });
			response.on("error", reject);
			response.on("end", () => resolve({ status: response.statusCode, headers: response.headers, body }));
		});
		request.on("error", reject);
		request.setTimeout(2000, () => request.destroy(new Error(`GET ${pathname} timed out`)));
	});
}

test("main.js boots and serves the editor and missing routes", { timeout: 20000 }, async (t) => {
	const savedPath = path.join(root, "_SAVED");
	const savedBefore = (await readdir(savedPath, { recursive: true })).sort();
	const port = await freePort();
	const child = spawn(process.execPath, ["main.js"], {
		cwd: root,
		env: { ...process.env, PORT: String(port) },
		stdio: ["ignore", "pipe", "pipe"],
	});
	let output = "";
	let spawnError;
	child.stdout.on("data", (chunk) => { output += chunk; });
	child.stderr.on("data", (chunk) => { output += chunk; });
	child.on("error", (error) => { spawnError = error; });
	const exited = new Promise((resolve) => child.once("exit", resolve));

	t.after(async () => {
		if (child.exitCode === null && child.signalCode === null && child.pid) {
			child.kill("SIGTERM");
			const forceKill = setTimeout(() => child.kill("SIGKILL"), 2000);
			try {
				await exited;
			} finally {
				clearTimeout(forceKill);
			}
		}
		assert.deepEqual((await readdir(savedPath, { recursive: true })).sort(), savedBefore,
			"boot test must not create files in _SAVED");
	});

	const deadline = Date.now() + 10000;
	while (!(await isListening(port))) {
		assert.ifError(spawnError);
		assert.ok(child.exitCode === null && child.signalCode === null,
			`Server exited before listening (code ${child.exitCode}, signal ${child.signalCode}):\n${output}`);
		assert.ok(Date.now() < deadline, `Server did not listen on PORT=${port}:\n${output}`);
		await delay(50);
	}

	const editor = await get(port, "/go_full?noAutosave=1");
	assert.equal(editor.status, 200);
	assert.match(editor.headers["content-type"], /^text\/html\b/);
	assert.match(editor.body, /go_full\.swf/);
	assert.equal((await get(port, "/nope")).status, 404);
});
