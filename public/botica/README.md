# Botica Pirata

Juego de cartas para dos con estética anime de piratas y boticarias. Es una página estática independiente del tracker: Vite copia esta carpeta tal cual y queda publicada en `/forge/botica/`.

- `index.html`: el juego completo (reglas, interfaz y conexión).
- `paho-mqtt.min.js`: [Eclipse Paho](https://github.com/eclipse-paho/paho.mqtt.javascript) 1.1.0, licencia EDL-1.0 (`paho-mqtt.LICENSE.txt`).
- `peerjs.min.js`: [PeerJS](https://github.com/peers/peerjs) 1.5.4, licencia MIT (`peerjs.LICENSE.txt`).

Las dos librerías se cargan solo al usar el modo de dos celulares.

## Modos

- **Dos celulares:** una persona crea una sala y le pasa el link o el código de 5 letras a la otra.
- **Un solo celular:** se lo pasan por turnos y las cartas se tapan al pasarlo.
- **Contra la máquina:** práctica.

## Cómo se conectan los dos celulares

Hay dos enlaces en paralelo y el juego usa el que llegue:

1. **Por intermediario:** cada teléfono se conecta a brokers MQTT públicos y gratuitos (HiveMQ, EMQX, Mosquitto) y publica el estado de la mesa. Funciona en cualquier red. El contenido va cifrado con una clave derivada del código de sala, así que el broker no ve nombres ni cartas.
2. **Directo:** WebRTC vía PeerJS. Es más rápido, pero muchas redes móviles lo bloquean.

Son servicios de terceros sin garantía. Si ninguno responde, siguen funcionando el modo de un solo celular y el de práctica.

Para probarlo en tu máquina alcanza con abrir `index.html` en el navegador.
