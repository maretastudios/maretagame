# MaretaGame MVP

Juego de tablero online por turnos con temática canaria, estilo premium oscuro, salas públicas o privadas y soporte para 2 a 4 jugadores.

## Estructura

- `client/index.html`: cliente web HTML/CSS/JS.
- `server/src/index.js`: servidor Express + Colyseus.
- `server/src/rooms/MaretaRoom.js`: lógica de sala, turnos, tablero y puntos.

## Ejecutar

```bash
cd output/maretagame/server
npm install
npm start
```

Luego abre:

```bash
http://localhost:2567
```

## MVP incluido

- Crear sala pública o privada.
- Entrar con nombre temporal.
- Host inicia la partida.
- Tablero cuadrado de 24 casillas.
- Dado, puntos, tienda, trampa, turbo y eventos.
- Mejoras comprables.
- Victoria al terminar 5 minutos.
- Derrota automática al desconectar.
