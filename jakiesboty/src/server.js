const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const BotManager = require('./botManager');

const app = express();
const server = http.createServer(app);
const io = new Server(server, {
  cors: { origin: '*' }
});

const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));

const botManager = new BotManager(io);

// REST API

app.get('/api/bots', (req, res) => {
  res.json(botManager.listBots());
});

app.post('/api/bots', (req, res) => {
  const { name, host, port, version, auth, password, antiafk, reconnect, joinMessage, worldMessage, proxy } = req.body;
  if (!name || !host) return res.status(400).json({ error: 'Brakuje nazwy lub adresu serwera' });
  const id = uuidv4();
  botManager.createBot({
    id, name, host,
    port: parseInt(port) || 25565,
    version: version || '1.21.4',
    auth: auth || 'offline',
    password: password || null,
    antiafk: antiafk !== false,
    reconnect: reconnect !== false,
    joinMessage: joinMessage || '',
    worldMessage: worldMessage || '',
    proxy: proxy || null
  });
  res.json({ id, message: 'Bot tworzony...' });
});

app.delete('/api/bots/:id', (req, res) => {
  botManager.removeBot(req.params.id);
  res.json({ message: 'Bot usunięty' });
});

app.post('/api/bots/:id/stop', (req, res) => {
  botManager.stopBot(req.params.id);
  res.json({ message: 'Bot zatrzymany' });
});

app.post('/api/bots/:id/start', (req, res) => {
  botManager.startBot(req.params.id);
  res.json({ message: 'Bot startuje...' });
});

app.post('/api/bots/:id/reconnect', (req, res) => {
  botManager.reconnectBot(req.params.id);
  res.json({ message: 'Reconnect...' });
});

app.post('/api/bots/:id/chat', (req, res) => {
  const { message } = req.body;
  if (!message) return res.status(400).json({ error: 'Brak wiadomości' });
  botManager.sendChat(req.params.id, message);
  res.json({ message: 'Wysłano' });
});

app.get('/api/bots/:id/logs', (req, res) => {
  res.json(botManager.getLogs(req.params.id));
});

app.get('/api/stats', (req, res) => {
  const bots = botManager.listBots();
  res.json({
    total: bots.length,
    online: bots.filter(b => b.status === 'online').length,
    offline: bots.filter(b => b.status === 'offline').length,
    connecting: bots.filter(b => b.status === 'connecting').length
  });
});

// Socket.IO
io.on('connection', (socket) => {
  socket.emit('bots:list', botManager.listBots());

  socket.on('bot:chat', ({ id, message }) => {
    botManager.sendChat(id, message);
  });

  socket.on('bot:stop', ({ id }) => botManager.stopBot(id));
  socket.on('bot:start', ({ id }) => botManager.startBot(id));
  socket.on('bot:reconnect', ({ id }) => botManager.reconnectBot(id));
  socket.on('bot:delete', ({ id }) => botManager.removeBot(id));
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, '../public/index.html'));
});

server.listen(PORT, () => {
  console.log(`CloudBot MC uruchomiony na porcie ${PORT}`);
});
