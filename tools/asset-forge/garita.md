# Garita de El Morro

`coast_garita.glb` es un modelo original hecho a partir de referencias históricas y visuales. Representa el tipo de garita circular de El Morro. Las proporciones se ajustaron a los accesos y plataformas que ya usa el juego. El tamaño se eligió para la cámara y el recorrido existentes. No equivale a un levantamiento métrico de una garita en particular.

El modelo conserva el piso y la orientación de cada punto del mapa. El coronamiento, la cornisa y el soporte inferior están modelados en la malla. La entrada y tres mirillas atraviesan el muro. El juego aplica el material de enlucido a las dos primitivas y registra la malla para las pruebas de línea de visión. La versión procedural sigue disponible si el GLB no carga.

| Resultado | Medida |
| --- | --- |
| Malla final | 4 956 triángulos |
| Primitivas por garita | 2 |
| GLB antes de Meshopt | 656 944 bytes |
| GLB final | 224 804 bytes |

## Regenerar y verificar

Desde la raíz del repositorio, con las dependencias principales y las de `tools/asset-forge` instaladas, ejecuta estos comandos en un directorio de trabajo nuevo.

    node scripts/garita-asset.mjs tools/asset-forge/out/garita-original.glb
    node tools/asset-forge/pack.mjs tools/asset-forge/out/garita-original.glb tools/asset-forge/out/coast_garita.glb prop
    node tests/coastal-assets.mjs

El último comando comprueba el archivo que usa el juego en `public/assets/glb`. La prueba valida dimensiones, presupuesto y rayos de visión a través de la entrada y las mirillas.

## Referencias

- El informe cultural del National Park Service muestra el tipo de garita de mampostería con cúpula y remate esférico. [El Morro Esplanade Cultural Landscape Report, 2021](https://irma.nps.gov/DataStore/FileSource/Get/2285222)
- El levantamiento HABS PR-48 documenta el fuerte y sus bastiones. [Library of Congress](https://www.loc.gov/item/pr0076/)
- Las fotos de Jaro Nemčok y EgorovaSvetlana muestran proporciones, entrada y aberturas. Se usaron como referencia visual. Los píxeles de las fotos no forman parte del GLB. [Bastión del Carmen](https://commons.wikimedia.org/wiki/File:A_sentry_box_FortElMorro_SanJuan_PuertoRico.jpg) · [Garita de El Morro](https://commons.wikimedia.org/wiki/File:Castillo_San_Felipe_del_Morro_Garita_Bartizans.jpg)

## Capturas del juego

[Desde el acceso](../../docs/media/garita-el-morro-outside.jpg) · [Desde el interior](../../docs/media/garita-el-morro-inside.jpg)
