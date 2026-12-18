const http = require("http")
const fs = require("fs")
const path = require("path")
const { WebSocketServer } = require("ws")

const PORT = process.env.PORT || 3000
const roblox = new Set()
const browsers = new Set()

const server = http.createServer(async (req, res) => {
	const url = new URL(req.url, "http://localhost")

	if (url.pathname === "/api/search") {
		try {
			const q = encodeURIComponent(url.searchParams.get("q") || "")
			const r = await fetch(`https://scriptblox.com/api/script/search?q=${q}&max=20`)
			res.setHeader("content-type", "application/json")
			return res.end(await r.text())
		} catch {
			res.statusCode = 502
			return res.end("{}")
		}
	}

	res.setHeader("content-type", "text/html")
	res.end(fs.readFileSync(path.join(__dirname, "index.html")))
})

const wss = new WebSocketServer({ noServer: true })

server.on("upgrade", (req, socket, head) => {
	wss.handleUpgrade(req, socket, head, (ws) => {
		const isRoblox = req.url === "/ws"
		const mine = isRoblox ? roblox : browsers
		const theirs = isRoblox ? browsers : roblox

		mine.add(ws)
		ws.alive = true
		ws.on("pong", () => (ws.alive = true))

		// Late browsers get the current player instantly.
		if (!isRoblox) for (const r of roblox) if (r.hello) ws.send(r.hello)

		ws.on("message", (raw) => {
			const text = raw.toString()
			if (isRoblox) {
				try {
					if (JSON.parse(text).type === "hello") ws.hello = text
				} catch {}
			}
			for (const t of theirs) t.send(text)
		})

		ws.on("close", () => {
			mine.delete(ws)
			if (isRoblox) for (const b of browsers) b.send(JSON.stringify({ type: "bye" }))
		})
	})
})

// Keeps Render's proxy from dropping idle sockets.
setInterval(() => {
	for (const ws of [...roblox, ...browsers]) {
		if (!ws.alive) {
			ws.terminate()
			continue
		}
		ws.alive = false
		ws.ping()
	}
}, 30000)

server.listen(PORT, () => console.log("boba.cc on " + PORT))