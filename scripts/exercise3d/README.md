# Figura 3D de las demostraciones

- `public/exercises/human.bin` y `human.json`: malla, esqueleto y mapa de músculos.
- Origen: malla base de MakeHuman exportada con el add-on MPFB de Blender (salida CC0).

## Regenerar la figura

1. `blender -b --factory-startup -P build_human.py -- raw.blend`
2. `blender -b --factory-startup raw.blend -P dump.py -- raw.npz`
3. `python build_mesh.py raw.npz ../../public/exercises`

## Revisar las poses

Con `npm run dev`, abrí `/scripts/exercise3d/lab.html`. Muestra cada ejercicio al inicio y al final;
en rojo, cuántos centímetros le faltan a una mano o un pie para llegar a su apoyo.
Parámetros: `?ids=dominadas,hip-thrust&views=0:5,90:5&p=0,0.5,1&rep=1&s=400`.
