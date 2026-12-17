# Texture & HDRI credits

The following textures and HDRI come from [Poly Haven](https://polyhaven.com) under CC0.
The `floor_*`, `wall_*` and `concrete_*` maps are the 2K JPG downloads (normal maps are the OpenGL `nor_gl` variant), checked against Poly Haven's published MD5 and re-encoded at JPEG quality 85.

| file | Poly Haven asset |
|---|---|
| hdri/factory_1k.hdr | empty_warehouse_01 |
| textures/floor_* | concrete_floor_painted |
| textures/wall_* | corrugated_iron_02 |
| textures/concrete_* | concrete_floor_worn_001 |

`textures/press-cover-normal.png` is an original 960 × 576 tangent-space normal map generated in Blender Cycles with `tools/3d/bake_press_cover.py`.

`textures/equipment-normal.png` and `textures/equipment-shading.png` are original 1792 × 1792 atlases. Each stores 64 local equipment details from `tools/3d/bake_equipment.py`. The first is a Cycles tangent-space bake. The second holds procedural linear shading values.
