const mineflayer = require('mineflayer');

const MAX_LOGS = 200;

class BotManager {
  constructor(io) {
    this.io = io;
    this.bots = {};
    this.logs = {};
    this.configs = {};
    this.reconnectTimers = {};
    this.uptimeStart = {};
  }

  log(id, type, message) {
    const entry = {
      time: new Date().toLocaleTimeString('pl-PL', { hour12: false }),
      type,
      message
    };
    if (!this.logs[id]) this.logs[id] = [];
    this.logs[id].push(entry);
    if (this.logs[id].length > MAX_LOGS) this.logs[id].shift();
    this.io.emit('bot:log', { id, ...entry });
  }

  listBots() {
    return Object.values(this.configs).map(cfg => {
      const uptime = this.uptimeStart[cfg.id]
        ? Math.floor((Date.now() - this.uptimeStart[cfg.id]) / 1000)
        : 0;
      return {
        id: cfg.id,
        name: cfg.name,
        host: cfg.host,
        port: cfg.port,
        version: cfg.version,
        auth: cfg.auth,
        status: cfg.status || 'offline',
        uptime,
        antiafk: cfg.antiafk,
        reconnect: cfg.reconnect,
        joinMessage: cfg.joinMessage,
        worldMessage: cfg.worldMessage,
        proxy: cfg.proxy ? { host: cfg.proxy.host, port: cfg.proxy.port } : null
      };
    });
  }

  getLogs(id) {
    return this.logs[id] || [];
  }

  createBot(cfg) {
    cfg.status = 'connecting';
    this.configs[cfg.id] = cfg;
    this.logs[cfg.id] = [];
    this._connect(cfg.id);
    this._emit();
  }

  _connect(id) {
    const cfg = this.configs[id];
    if (!cfg) return;

    cfg.status = 'connecting';
    this.log(id, 'info', `Łączenie z ${cfg.host}:${cfg.port}...`);
    this._emit();

    const botOpts = {
      host: cfg.host,
      port: cfg.port,
      username: cfg.name,
      version: cfg.version,
      auth: cfg.auth === 'microsoft' ? 'microsoft' : 'offline',
      hideErrors: false,
      checkTimeoutInterval: 30000
    };

    if (cfg.proxy) {
      const Socks = require('socks').SocksClient;
      botOpts.connect = (client) => {
        Socks.createConnection({
          proxy: { host: cfg.proxy.host, port: parseInt(cfg.proxy.port), type: 5 },
          command: 'connect',
          destination: { host: cfg.host, port: cfg.port }
        }).then(({ socket }) => {
          client.setSocket(socket);
          client.emit('connect');
        }).catch(err => {
          this.log(id, 'err', `Błąd proxy: ${err.message}`);
        });
      };
    }

    let bot;
    try {
      bot = mineflayer.createBot(botOpts);
    } catch (err) {
      this.log(id, 'err', `Błąd tworzenia bota: ${err.message}`);
      cfg.status = 'offline';
      this._emit();
      return;
    }

    this.bots[id] = bot;

    bot.once('login', () => {
      cfg.status = 'online';
      this.uptimeStart[id] = Date.now();
      this.log(id, 'ok', `Połączono z ${cfg.host}:${cfg.port} jako ${cfg.name}`);
      this._emit();

      if (cfg.joinMessage) {
        setTimeout(() => {
          try { bot.chat(cfg.joinMessage); } catch (e) {}
          this.log(id, 'info', `Wysłano wiadomość powitalną: ${cfg.joinMessage}`);
        }, 1500);
      }
    });

    bot.on('spawn', () => {
      if (cfg.antiafk) this._startAntiAFK(id);
    });

    bot.on('chat', (username, message) => {
      if (username === cfg.name) return;
      this.log(id, 'chat', `<${username}> ${message}`);
    });

    bot.on('message', (jsonMsg) => {
      const text = jsonMsg.toString();
      if (text && text.trim()) {
        this.log(id, 'msg', text.trim());
      }
    });

    bot.on('kicked', (reason) => {
      let msg = reason;
      try { msg = JSON.parse(reason)?.text || reason; } catch (e) {}
      cfg.status = 'offline';
      this.uptimeStart[id] = null;
      this.log(id, 'warn', `Wyrzucony: ${msg}`);
      this._cleanup(id);
      this._emit();
      if (cfg.reconnect) this._scheduleReconnect(id);
    });

    bot.on('error', (err) => {
      this.log(id, 'err', `Błąd: ${err.message}`);
    });

    bot.on('end', (reason) => {
      if (cfg.status === 'online') {
        cfg.status = 'offline';
        this.uptimeStart[id] = null;
        this.log(id, 'warn', `Rozłączono: ${reason || 'nieznany powód'}`);
        this._emit();
        if (cfg.reconnect) this._scheduleReconnect(id);
      }
    });
  }

  _startAntiAFK(id) {
    const bot = this.bots[id];
    const cfg = this.configs[id];
    if (!bot || !cfg) return;

    if (cfg._antiafkInterval) clearInterval(cfg._antiafkInterval);

    cfg._antiafkInterval = setInterval(() => {
      if (!this.bots[id] || cfg.status !== 'online') {
        clearInterval(cfg._antiafkInterval);
        return;
      }
      try {
        const actions = ['jump', 'sneak', 'rotate'];
        const action = actions[Math.floor(Math.random() * actions.length)];
        if (action === 'jump') {
          bot.setControlState('jump', true);
          setTimeout(() => { try { bot.setControlState('jump', false); } catch(e){} }, 300);
        } else if (action === 'sneak') {
          bot.setControlState('sneak', true);
          setTimeout(() => { try { bot.setControlState('sneak', false); } catch(e){} }, 500);
        } else if (action === 'rotate') {
          bot.look(Math.random() * Math.PI * 2, (Math.random() - 0.5) * 0.5, false);
        }
      } catch (e) {}
    }, 25000 + Math.random() * 10000);
  }

  _scheduleReconnect(id) {
    const cfg = this.configs[id];
    if (!cfg) return;
    const delay = 5000;
    this.log(id, 'warn', `Auto-reconnect za 5 sekund...`);
    this.reconnectTimers[id] = setTimeout(() => {
      if (this.configs[id]) {
        this.log(id, 'info', `Próba ponownego połączenia...`);
        this._connect(id);
      }
    }, delay);
  }

  _cleanup(id) {
    const cfg = this.configs[id];
    if (cfg && cfg._antiafkInterval) {
      clearInterval(cfg._antiafkInterval);
      cfg._antiafkInterval = null;
    }
    if (this.bots[id]) {
      try { this.bots[id].end(); } catch (e) {}
      delete this.bots[id];
    }
    if (this.reconnectTimers[id]) {
      clearTimeout(this.reconnectTimers[id]);
      delete this.reconnectTimers[id];
    }
  }

  stopBot(id) {
    const cfg = this.configs[id];
    if (!cfg) return;
    cfg.reconnect = false;
    cfg.status = 'offline';
    this.uptimeStart[id] = null;
    this._cleanup(id);
    this.log(id, 'info', 'Bot zatrzymany ręcznie');
    this._emit();
  }

  startBot(id) {
    const cfg = this.configs[id];
    if (!cfg) return;
    if (cfg.status === 'online' || cfg.status === 'connecting') return;
    cfg.reconnect = true;
    this._connect(id);
  }

  reconnectBot(id) {
    const cfg = this.configs[id];
    if (!cfg) return;
    this._cleanup(id);
    cfg.status = 'connecting';
    cfg.reconnect = true;
    this.log(id, 'info', 'Ręczny reconnect...');
    this._emit();
    setTimeout(() => this._connect(id), 1000);
  }

  removeBot(id) {
    this._cleanup(id);
    delete this.bots[id];
    delete this.configs[id];
    delete this.logs[id];
    delete this.uptimeStart[id];
    this.io.emit('bot:removed', { id });
    this._emit();
  }

  sendChat(id, message) {
    const bot = this.bots[id];
    const cfg = this.configs[id];
    if (!bot || cfg?.status !== 'online') {
      this.log(id, 'warn', `Nie można wysłać — bot offline`);
      return;
    }
    try {
      bot.chat(message);
      this.log(id, 'chat', `[Ty] ${message}`);
    } catch (e) {
      this.log(id, 'err', `Błąd wysyłania: ${e.message}`);
    }
  }

  _emit() {
    this.io.emit('bots:list', this.listBots());
  }
}

module.exports = BotManager;
