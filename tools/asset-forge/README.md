# Producción de modelos para Bloons of the Frontier

Este directorio se usa fuera del juego. El navegador solo necesita el GLB final. Las pruebas locales usaron Linux, Node 24, Python 3 y Blender 4.3.2.

## Prueba sin GPU

Desde la raíz del juego, con las dependencias del juego ya instaladas, ejecuta

```sh
COAST_OUT=tools/asset-forge/out/coast node scripts/coastal-assets.mjs
cd tools/asset-forge
npm ci
python3 forge.py doctor
python3 forge.py build out/exhibit --backend blender
for id in coast_faro coast_watch coast_case; do
  python3 forge.py build "out/$id" --input "out/coast/$id.glb" --profile prop
done
```

Usa un directorio nuevo por trabajo. Cada uno contiene model.glb y report.json con SHA-256, dimensiones, triángulos, recuento de primitivas, texturas y recuentos de animación. El modelo de Blender es una pieza de exhibición estática original. Las siguientes medidas corresponden al primer lote.

| Modelo | Bytes de origen | Bytes finales | Triángulos finales |
|---|---:|---:|---:|
| Faro | 266224 | 85648 | 5888 |
| Puesto de mando | 122252 | 38668 | 2072 |
| Estación | 60828 | 19128 | 984 |
| Cañón de exhibición | 242232 | 56196 | 3452 |

![Vista en primera persona de El Morro](../../docs/media/forge-el-morro.jpg)
![El Cañuelo en Isla de Cabras](../../docs/media/forge-cabras.jpg)

## Imagen a malla y rigging opcional

Los adaptadores CUDA quedan pendientes de prueba con hardware NVIDIA. Cada fetch descarga el código y los submódulos en la revisión indicada por sources.json. No instala dependencias ni pesos. Prepara entornos separados según los enlaces oficiales. Por defecto se busca .venv/bin/python bajo cada clon en ~/.frontier-forge. Puedes definir FORGE_HOME y las variables TRELLIS_PYTHON, TRIPOSG_PYTHON y UNIRIG_PYTHON con rutas absolutas.

- [TRELLIS.2](https://github.com/microsoft/TRELLIS.2) genera geometría y materiales. Requiere Linux y una GPU NVIDIA con al menos 24 GB.
- [TripoSG](https://github.com/VAST-AI-Research/TripoSG) genera geometría con al menos 8 GB de VRAM. Consulta el [artículo técnico](https://arxiv.org/abs/2502.06608). Planifica el acabado de materiales en Blender.
- [UniRig](https://github.com/VAST-AI-Research/UniRig) genera esqueleto y pesos. Usa una malla estática sin compresión y un directorio sin espacios. Comprueba articulaciones y deformaciones en Blender antes de animar.

```sh
python3 forge.py fetch trellis
python3 forge.py fetch triposg
python3 forge.py fetch unirig
# Tras configurar cada ambiente según su repositorio
python3 forge.py doctor
python3 forge.py build out/garita --backend trellis --input garita.png --profile hero
python3 forge.py build out/roca --backend triposg --input roca.png --profile prop
python3 forge.py build out/criatura --input criatura.glb --profile enemy --rig
```

La primera inferencia puede descargar pesos y requerir acceso autenticado. Las revisiones fijan el código de los tres proyectos. Registra por separado las versiones de los pesos y las licencias de las imágenes y dependencias antes de distribuir resultados. Revisa en particular [RMBG-1.4](https://huggingface.co/briaai/RMBG-1.4) y [RMBG-2.0](https://huggingface.co/briaai/RMBG-2.0), con condiciones específicas para uso comercial.

## Límites de exportación del proyecto

| Perfil | Triángulos | Lado máximo en píxeles | Bytes |
|---|---:|---:|---:|
| prop | 6000 | 1024 | 900000 |
| hero | 30000 | 2048 | 3500000 |
| enemy | 12000 | 1024 | 1500000 |
| foliage | 4000 | 512 | 450000 |

[glTF Transform](https://github.com/donmccurdy/glTF-Transform) y Meshopt comprimen la geometría. Se conserva el original si ya cumple los límites y la conversión no reduce su tamaño. Para modelos animados, reduce los triángulos antes del rigging. El control automático de recuentos no garantiza la calidad visual de las animaciones.

Revisa el GLB a escala real en metros, con Y hacia arriba. Comprueba pivote, materiales y silueta en primera persona. Solo después copia model.glb al nombre correspondiente en public/assets/glb. Desde la raíz ejecuta `node tests/coastal-assets.mjs`, `node --import tsx tests/breakwater.ts` y `npm run typecheck`. Verifica ambos mapas en un dispositivo físico antes de publicar.

## Fotogrametría, LiDAR y texturas de los fuertes

- Usa ocho o más fotos solapadas con permiso de uso y ejecuta **COLMAP + OpenMVS** con el comando de abajo. El OBJ texturizado requiere escala, pivote y revisión de la malla en Blender antes de pasar por `forge.py build`. [COLMAP, CVPR 2016](https://openaccess.thecvf.com/content_cvpr_2016/papers/Schonberger_Structure-From-Motion_Revisited_CVPR_2016_paper.pdf) · [OpenMVS](https://github.com/cdcseacave/openMVS/wiki/Usage)
- **PDAL** recorta puntos de suelo de un LAS/LAZ clasificado y exporta un GeoTIFF. Usa límites en metros en el CRS de salida y conserva el datum vertical de la fuente. Antes de convertirlo a la cuadrícula de un mapa, valida cobertura, píxeles sin datos y coincidencia con la ortofoto. [PDAL](https://pdal.io/en/stable/stages/writers.gdal.html) · [OpenTopography 3DEP](https://github.com/OpenTopography/OT_3DEP_Workflows)
- **KTX2** está activo para ladrillo y enlucido donde WebGL expone compresión de texturas. Reproduce la exportación con Basis Universal e ImageMagick. Añade `?forttex=webp` al juego para comparar el material anterior. Los KTX2 conservan 512 × 512 y mipmaps. Ambos archivos KTX2 suman más bytes que sus WebP. La mejora que se busca es el formato comprimido en memoria gráfica. [Khronos](https://github.com/KhronosGroup/glTF/tree/main/extensions/2.0/Khronos/KHR_texture_basisu) · [Three.js](https://threejs.org/docs/pages/KTX2Loader.html)

    python3 survey.py photo out/garita-fotos ./fotos-garita
    python3 survey.py lidar out/costa ./costa.laz --crs EPSG:32161 --bounds W S E N --cell 0.5
    bash fort-textures.sh out/fort-ktx2

Hunyuan3D-2 se agrega como alternativa para pruebas de assets ficticios. `forge.py fetch hunyuan` fija el código. Instala las dependencias en su ambiente CUDA y ejecuta `python3 forge.py build out/hunyuan --backend hunyuan --input criatura.png --profile enemy`. Añade `--paint` con una GPU apropiada si necesitas generar textura. Confirma la licencia y registra la revisión de los pesos antes de redistribuir. [Repositorio](https://github.com/Tencent-Hunyuan/Hunyuan3D-2) · [Artículo técnico](https://arxiv.org/abs/2501.12202)

Los adaptadores COLMAP, OpenMVS, PDAL y Hunyuan quedan como herramientas de producción. Este lote usa las cuadrículas del juego y no incluye una garita fotogramétrica nueva ni un modelo inferido con Hunyuan.
