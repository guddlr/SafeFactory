"""위험요소 .glb 를 코드로 만들 때 쓰는 공통 도구.

- 1 unit = 1 m, Y-up, 원점 = 바닥 중앙, 물체 정면 = +Z
- 상태가 바뀌는 부품은 Part(이름) 하나로 묶어 노드 이름을 정확히 지정한다.
  (예: Part("door") 안의 메시들은 glb 에서 door 노드의 자식이 됨 → 클라이언트가 door.visible 로 켜고 끔)
"""
import math

import numpy as np
import trimesh
from trimesh.transformations import rotation_matrix, translation_matrix
from trimesh.visual.material import PBRMaterial


def mat(name, rgb, rough=0.8, metal=0.0, emissive=None, alpha=255, texture=None, double=False):
    """texture: PIL 이미지 (표지판 글씨 등). 텍스처를 쓰면 Part.quad 로 만든 판에 붙인다.
    double: 앞뒤 모두 보이게 (얇은 꼬리표 등)."""
    kw = dict(name=name, baseColorFactor=[*rgb, alpha], roughnessFactor=rough, metallicFactor=metal,
              emissiveFactor=emissive, baseColorTexture=texture, doubleSided=double)
    if alpha < 255:
        kw["alphaMode"] = "BLEND"
    return PBRMaterial(**kw)


def rot_y(deg):
    return rotation_matrix(math.radians(deg), [0, 1, 0])


def rot_x(deg):
    return rotation_matrix(math.radians(deg), [1, 0, 0])


def rot_z(deg):
    return rotation_matrix(math.radians(deg), [0, 0, 1])


def T(x, y, z):
    return translation_matrix([x, y, z])


class Part:
    """이름 붙은 부품 = 재질별 메시 묶음. transform 은 부품 전체에 적용(예: 경첩 기준 회전)."""

    def __init__(self, name, transform=None):
        self.name = name
        self.transform = np.eye(4) if transform is None else transform
        self.meshes = {}  # material -> [mesh]
        self.uvs = {}     # material -> [uv 배열] (텍스처 재질만)

    def add(self, mesh, material, uv=None):
        self.meshes.setdefault(material, []).append(mesh)
        if uv is not None:
            self.uvs.setdefault(material, []).append(np.asarray(uv, float))
        return mesh

    def quad(self, material, w, h, transform):
        """텍스처를 붙일 사각 판. 로컬 XY 평면, 정면 = +Z, 이미지 위쪽 = +Y."""
        v = [[-w / 2, -h / 2, 0], [w / 2, -h / 2, 0], [w / 2, h / 2, 0], [-w / 2, h / 2, 0]]
        uv = [[0, 0], [1, 0], [1, 1], [0, 1]]
        m = trimesh.Trimesh(vertices=v, faces=[[0, 1, 2], [0, 2, 3]], process=False)
        m.apply_transform(transform)
        return self.add(m, material, uv)

    def box(self, material, size, pos, rot=None):
        m = trimesh.creation.box(extents=size)
        if rot is not None:
            m.apply_transform(rot)
        m.apply_translation(pos)
        return self.add(m, material)

    def cyl(self, material, r, h, pos, rot=None, sections=24):
        """기본 축 = Y."""
        m = trimesh.creation.cylinder(radius=r, height=h, sections=sections)
        m.apply_transform(rot_x(90))
        if rot is not None:
            m.apply_transform(rot)
        m.apply_translation(pos)
        return self.add(m, material)

    def sphere(self, material, r, pos, scale=(1, 1, 1), subdiv=2):
        m = trimesh.creation.icosphere(subdivisions=subdiv, radius=r)
        m.apply_scale(scale)
        m.apply_translation(pos)
        return self.add(m, material)

    def bar(self, material, a, b, t=0.03):
        """점 a→b 를 잇는 각재 (3D)."""
        a, b = np.asarray(a, float), np.asarray(b, float)
        v = b - a
        n = np.linalg.norm(v)
        m = trimesh.creation.box(extents=[t, t, n])
        z = np.array([0, 0, 1.0])
        d = v / n
        axis = np.cross(z, d)
        if np.linalg.norm(axis) > 1e-9:
            m.apply_transform(rotation_matrix(math.acos(np.clip(np.dot(z, d), -1, 1)), axis))
        elif d[2] < 0:
            m.apply_transform(rotation_matrix(math.pi, [1, 0, 0]))
        m.apply_translation((a + b) / 2)
        return self.add(m, material)

    def prism(self, material, pts2d, thick, transform):
        """XY 평면의 볼록 다각형을 Z 두께로 돌출. transform 으로 배치."""
        n = len(pts2d)
        v = [[x, y, -thick / 2] for x, y in pts2d] + [[x, y, thick / 2] for x, y in pts2d]
        f = []
        for i in range(1, n - 1):
            f += [[0, i + 1, i], [n, n + i, n + i + 1]]
        for i in range(n):
            j = (i + 1) % n
            f += [[i, j, n + j], [i, n + j, n + i]]
        m = trimesh.Trimesh(vertices=v, faces=f)
        m.fix_normals()
        m.apply_transform(transform)
        return self.add(m, material)


def export(parts, path):
    scene = trimesh.Scene()
    base = scene.graph.base_frame
    tris = 0
    for p in parts:
        scene.graph.update(frame_to=p.name, frame_from=base, matrix=p.transform)
        for k, (material, meshes) in enumerate(p.meshes.items()):
            uvs = p.uvs.get(material)
            if uvs:
                # 텍스처 재질: 정점 병합 없이 이어 붙여 UV 순서를 유지
                verts, faces, off = [], [], 0
                for mm in meshes:
                    verts.append(mm.vertices)
                    faces.append(mm.faces + off)
                    off += len(mm.vertices)
                m = trimesh.Trimesh(vertices=np.vstack(verts), faces=np.vstack(faces), process=False)
                m.visual = trimesh.visual.TextureVisuals(uv=np.vstack(uvs), material=material)
            else:
                m = trimesh.util.concatenate(meshes)
                m.visual = trimesh.visual.TextureVisuals(material=material)
            tris += len(m.faces)
            scene.add_geometry(m, node_name=f"{p.name}__{material.name}", geom_name=f"{p.name}__{material.name}",
                               parent_node_name=p.name)
    path.parent.mkdir(parents=True, exist_ok=True)
    scene.export(path)
    return tris
