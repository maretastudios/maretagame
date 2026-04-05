import { Room } from 'colyseus';
import { Schema, MapSchema, ArraySchema, type, defineTypes } from '@colyseus/schema';

const UPGRADE_COSTS = {
  doubleDice: 3,
  shield: 3,
  pointBoost: 4,
  steal: 4,
  coinBoost: 2
};

const COLORS = ['#f0be6a', '#62c0ff', '#dd6e82', '#7ed38b'];

class PlayerState extends Schema {
  constructor() {
    super();
    this.sessionId = '';
    this.name = '';
    this.position = 0;
    this.points = 0;
    this.coins = 2;
    this.connected = true;
    this.color = '#ffffff';
    this.inventory = new ArraySchema();
    this.hasShield = false;
    this.pointBoost = false;
    this.coinBoost = false;
  }
}

defineTypes(PlayerState, {
  sessionId: 'string',
  name: 'string',
  position: 'number',
  points: 'number',
  coins: 'number',
  connected: 'boolean',
  color: 'string',
  inventory: ['string'],
  hasShield: 'boolean',
  pointBoost: 'boolean',
  coinBoost: 'boolean'
});

class TileState extends Schema {
  constructor(name = '', type = 'normal', label = 'Normal') {
    super();
    this.name = name;
    this.type = type;
    this.label = label;
  }
}

defineTypes(TileState, {
  name: 'string',
  type: 'string',
  label: 'string'
});

class GameState extends Schema {
  constructor() {
    super();
    this.players = new MapSchema();
    this.board = new ArraySchema();
    this.logs = new ArraySchema();
    this.phase = 'lobby';
    this.currentTurn = '';
    this.hostSessionId = '';
    this.remainingSeconds = 300;
    this.lastRolledBy = '';
    this.visibility = 'public';
  }
}

defineTypes(GameState, {
  players: { map: PlayerState },
  board: [TileState],
  logs: ['string'],
  phase: 'string',
  currentTurn: 'string',
  hostSessionId: 'string',
  remainingSeconds: 'number',
  lastRolledBy: 'string',
  visibility: 'string'
});

function createBoard() {
  const names = [
    ['Puerto de la Mareta', 'start', 'Meta'],
    ['Jable Claro', 'points', 'Puntos'],
    ['Malpaís Viejo', 'trap', 'Trampa'],
    ['Charco Azul', 'boost', 'Turbo'],
    ['Tienda del Roque', 'shop', 'Tienda'],
    ['Caldera Mansa', 'points', 'Puntos'],
    ['Brisa de Alisio', 'event', 'Evento'],
    ['Arena Negra', 'trap', 'Trampa'],
    ['Bajamar', 'points', 'Puntos'],
    ['Roque Dorado', 'shop', 'Tienda'],
    ['Islote Vivo', 'boost', 'Turbo'],
    ['Montaña de Fuego', 'event', 'Evento'],
    ['Costa de Tindaya', 'points', 'Puntos'],
    ['Playa de Sal', 'shop', 'Tienda'],
    ['Barranco Oscuro', 'trap', 'Trampa'],
    ['Faro Antiguo', 'points', 'Puntos'],
    ['Muelle Viejo', 'boost', 'Turbo'],
    ['Lava Serena', 'event', 'Evento'],
    ['Marea Alta', 'points', 'Puntos'],
    ['Duna Noble', 'shop', 'Tienda'],
    ['Cueva del Viento', 'trap', 'Trampa'],
    ['Charca de Oro', 'event', 'Evento'],
    ['Camino Volcán', 'points', 'Puntos'],
    ['Plaza Atlante', 'shop', 'Tienda']
  ];
  return names.map(([name, type, label]) => new TileState(name, type, label));
}

export class MaretaRoom extends Room {
  onCreate(options) {
    this.setState(new GameState());
    this.maxClients = 4;
    this.autoDispose = true;
    this.state.board.push(...createBoard());
    this.state.visibility = options.visibility || 'public';
    this.roomId = this.state.visibility === 'private'
      ? (options.roomCode || Math.random().toString(36).slice(2, 8).toUpperCase())
      : this.roomId;

    this.onMessage('startGame', (client) => this.startGame(client));
    this.onMessage('rollDice', (client) => this.rollDice(client));
    this.onMessage('endTurn', (client) => this.endTurn(client));
    this.onMessage('buyUpgrade', (client, data) => this.buyUpgrade(client, data));

    this.clock.setInterval(() => {
      if (this.state.phase === 'playing') {
        this.state.remainingSeconds -= 1;
        if (this.state.remainingSeconds <= 0) this.finishGame();
      }
    }, 1000);
  }

  onJoin(client, options) {
    if (this.state.phase !== 'lobby') throw new Error('La partida ya empezó.');
    const player = new PlayerState();
    player.sessionId = client.sessionId;
    player.name = (options.name || 'Jugador').slice(0, 16);
    player.color = COLORS[this.clients.length - 1] || '#ffffff';
    this.state.players.set(client.sessionId, player);
    if (!this.state.hostSessionId) this.state.hostSessionId = client.sessionId;
    this.addLog(`${player.name} entró en la sala.`);
  }

  onLeave(client) {
    const player = this.state.players.get(client.sessionId);
    if (!player) return;
    if (this.state.phase === 'playing') {
      player.connected = false;
      player.points = Math.max(0, player.points - 200);
      this.addLog(`${player.name} se desconectó y queda derrotado.`);
      this.state.players.delete(client.sessionId);
      if (this.state.currentTurn === client.sessionId) this.advanceTurn();
      if (this.state.players.size <= 1) this.finishGame();
    } else {
      this.state.players.delete(client.sessionId);
      this.addLog(`${player.name} salió de la sala.`);
    }
    if (this.state.hostSessionId === client.sessionId) {
      const next = Array.from(this.state.players.keys())[0] || '';
      this.state.hostSessionId = next;
    }
  }

  startGame(client) {
    if (client.sessionId !== this.state.hostSessionId) return;
    if (this.state.players.size < 2) return;
    this.state.phase = 'playing';
    this.state.remainingSeconds = 300;
    this.state.currentTurn = Array.from(this.state.players.keys())[0];
    this.state.lastRolledBy = '';
    this.addLog('La partida ha comenzado.');
    this.broadcast('toast', 'Partida iniciada.');
  }

  rollDice(client) {
    if (this.state.phase !== 'playing') return;
    if (this.state.currentTurn !== client.sessionId) return;
    if (this.state.lastRolledBy === client.sessionId) return;
    const player = this.state.players.get(client.sessionId);
    if (!player) return;

    let dice = 1 + Math.floor(Math.random() * 6);
    const idx = player.inventory.indexOf('doubleDice');
    if (idx !== -1) {
      dice += 2;
      player.inventory.splice(idx, 1);
      this.addLog(`${player.name} usa Doble Impulso.`);
    }

    const prev = player.position;
    player.position = (player.position + dice) % this.state.board.length;
    if (player.position < prev) {
      player.points += 120;
      player.coins += player.coinBoost ? 2 : 1;
      this.addLog(`${player.name} pasa meta y gana bonus.`);
    }

    this.resolveTile(player);
    this.state.lastRolledBy = client.sessionId;
    this.addLog(`${player.name} tira ${dice} y cae en ${this.state.board[player.position].name}.`);
  }

  resolveTile(player) {
    const tile = this.state.board[player.position];
    switch (tile.type) {
      case 'points': {
        let gain = 100;
        if (player.pointBoost) {
          gain *= 2;
          player.pointBoost = false;
        }
        player.points += gain;
        break;
      }
      case 'trap': {
        if (player.hasShield) {
          player.hasShield = false;
          this.addLog(`${player.name} bloquea una trampa con Escudo de Lava.`);
        } else {
          player.points = Math.max(0, player.points - 80);
        }
        break;
      }
      case 'boost': {
        player.position = (player.position + 2) % this.state.board.length;
        player.points += 30;
        break;
      }
      case 'event': {
        const roll = Math.floor(Math.random() * 4);
        if (roll === 0) player.points += 90;
        if (roll === 1) player.coins += 1;
        if (roll === 2) player.points = Math.max(0, player.points - 50);
        if (roll === 3) player.position = (player.position + 1) % this.state.board.length;
        break;
      }
      case 'shop': {
        player.coins += 1;
        break;
      }
      case 'start': {
        player.points += 50;
        break;
      }
    }
  }

  buyUpgrade(client, data) {
    const player = this.state.players.get(client.sessionId);
    if (!player || this.state.phase !== 'playing') return;
    const upgrade = data?.upgrade;
    const cost = UPGRADE_COSTS[upgrade];
    if (!cost || player.coins < cost) return;
    player.coins -= cost;

    if (upgrade === 'shield') player.hasShield = true;
    else if (upgrade === 'pointBoost') player.pointBoost = true;
    else if (upgrade === 'coinBoost') player.coinBoost = true;
    else if (upgrade === 'steal') {
      const others = Array.from(this.state.players.values()).filter(p => p.sessionId !== client.sessionId);
      const target = others.sort((a,b) => b.points - a.points)[0];
      if (target) {
        const stolen = Math.min(60, target.points);
        target.points -= stolen;
        player.points += stolen;
      }
    } else if (upgrade === 'doubleDice') {
      player.inventory.push('doubleDice');
    }

    if (!['shield', 'pointBoost', 'coinBoost'].includes(upgrade)) {
      player.inventory.push(upgrade);
    }

    this.addLog(`${player.name} compra ${upgrade}.`);
  }

  endTurn(client) {
    if (this.state.phase !== 'playing') return;
    if (this.state.currentTurn !== client.sessionId) return;
    if (this.state.lastRolledBy !== client.sessionId) return;
    this.advanceTurn();
  }

  advanceTurn() {
    const ids = Array.from(this.state.players.keys());
    if (!ids.length) return;
    const currentIndex = ids.indexOf(this.state.currentTurn);
    const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % ids.length;
    this.state.currentTurn = ids[nextIndex];
    this.state.lastRolledBy = '';
  }

  finishGame() {
    this.state.phase = 'finished';
    this.addLog('La partida terminó.');
    this.broadcast('toast', 'Partida finalizada.');
  }

  addLog(text) {
    this.state.logs.push(text);
    while (this.state.logs.length > 30) this.state.logs.shift();
  }
}
