// Podman on Windows publishes container ports on 127.0.0.1 only.
// This forwarder listens on all network interfaces, so phones on the same Wi-Fi can connect.
// Usage: node web/tools/lan-proxy.js  (LISTEN_PORT=3001 TARGET_PORT=3000 by default)
const net = require('net');

const LISTEN_HOST = '0.0.0.0';
const LISTEN_PORT = Number(process.env.LISTEN_PORT || 3001);
const TARGET_HOST = '127.0.0.1';
const TARGET_PORT = Number(process.env.TARGET_PORT || 3000);

net.createServer((client) => {
  const upstream = net.connect(TARGET_PORT, TARGET_HOST);
  client.pipe(upstream);
  upstream.pipe(client);
  client.on('error', () => upstream.destroy());
  upstream.on('error', () => client.destroy());
}).listen(LISTEN_PORT, LISTEN_HOST, () => {
  console.log(`LAN proxy: http://${LISTEN_HOST}:${LISTEN_PORT} -> http://${TARGET_HOST}:${TARGET_PORT}`);
});
