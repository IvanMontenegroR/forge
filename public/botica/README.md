# Botica Pirata

Juego de cartas para dos con estética anime de piratas y boticarias. Es una página estática independiente del tracker: Vite copia esta carpeta tal cual y queda publicada en `/forge/botica/`.

- `index.html`: el juego completo (reglas, interfaz y conexión).
- `peerjs.min.js`: [PeerJS](https://github.com/peers/peerjs) 1.5.4, licencia MIT (`peerjs.LICENSE.txt`). Se carga solo al usar el modo de dos celulares.

## Modos

- **Dos celulares:** una persona crea una sala y le pasa el link o el código de 5 letras a la otra. Los teléfonos se conectan directo entre sí por WebRTC; el servidor público de PeerJS solo se usa para que se encuentren.
- **Un solo celular:** se lo pasan por turnos y las cartas se tapan al pasarlo.
- **Contra la máquina:** práctica.

Para probarlo en tu máquina alcanza con abrir `index.html` en el navegador.
