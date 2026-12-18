# El avatar v2 de Arais es el personaje por defecto

Ricardo pidió (2026-12-18) que el avatar modular v2 de Arais sea el personaje por defecto de Myria y que se publique al pasar las pruebas.

## Cómo

- Todo jugador que no se puso un atuendo clásico lleva el v2: el propio en tercera persona y los demás en las salas, con la chaqueta del color de cada jugador. Respira quieto, camina al moverse y saluda con H (o «Saludar» en la pausa).
- Se baja la primera vez que se ve un avatar, nunca al arrancar: en primera persona no se baja nada. Mientras tanto, o si no baja, se ve el avatar de bloques.
- El armario guarda el pelo y la chaqueta del v2 en el mismo `myria.armario` v1, en un campo nuevo `v2`. Lo guardado antes se lee igual; los atuendos clásicos (Correcaminos) siguen ahí y se pueden poner. Quien no se había puesto nada pasa del avatar de bloques al v2.
- Nada viaja por la red: el saludo y los recambios solo los ve quien los eligió.
- El Castillo y la Vuelta al Faro siguen con su propio arte (combate y kart).

## Lo que falta en el paquete

Carrera, salto, esquiva y pose de kart. Mientras Arais no los haga, Caminar se acelera al correr, la pose se congela en el aire y agacharse achica la figura como a los bloques. La melena y la chaqueta larga son recambios de prueba hechos por script (herramientas/avatar-v2.ts), no arte de Arais.
