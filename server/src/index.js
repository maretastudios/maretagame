import express from 'express';
import http from 'http';
import path from 'path';
import { fileURLToPath } from 'url';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { monitor } from '@colyseus/monitor';
import { MaretaRoom } from './rooms/MaretaRoom.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const app = express();
const server = http.createServer(app);

const gameServer = new Server({
  transport: new WebSocketTransport({ server })
});

gameServer.define('mareta_room', MaretaRoom);

app.use('/colyseus', monitor());
app.use('/', express.static(path.resolve(__dirname, '../../client')));

const port = Number(process.env.PORT || 2567);
server.listen(port, () => {
  console.log(`MaretaGame listo en http://localhost:${port}`);
});
