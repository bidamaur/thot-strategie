import * as THREE from "three";
import { describe, expect, it } from "vitest";
import { createChessPieceModel } from "./chess-piece-models";

const PIECES = ["k", "q", "r", "b", "n", "p"] as const;
const COLORS = ["w", "b"] as const;

describe("modèles 3D des pièces d'échecs", () => {
  it("crée douze volumes opaques avec les proportions de hauteur attendues", () => {
    const dimensions = new Map<string, THREE.Vector3>();

    for (const color of COLORS) {
      for (const type of PIECES) {
        const model = createChessPieceModel(color, type);
        const bounds = new THREE.Box3().setFromObject(model);
        const size = bounds.getSize(new THREE.Vector3());
        const materials: THREE.Material[] = [];

        model.traverse((object) => {
          if (object instanceof THREE.Mesh) {
            const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
            materials.push(...meshMaterials);
          }
        });

        expect(size.x).toBeGreaterThan(0);
        expect(size.y).toBeGreaterThan(0);
        expect(size.z).toBeGreaterThan(0);
        expect(materials.length).toBeGreaterThan(0);
        expect(materials.every((material) => !material.transparent)).toBe(true);
        dimensions.set(`${color}-${type}`, size);
      }
    }

    expect(dimensions.size).toBe(PIECES.length * COLORS.length);
    expect(dimensions.get("w-k")!.y).toBeGreaterThan(dimensions.get("w-q")!.y);
    expect(dimensions.get("w-q")!.y).toBeGreaterThan(dimensions.get("w-n")!.y);
    expect(dimensions.get("w-n")!.y).toBeGreaterThan(dimensions.get("w-r")!.y);
    expect(dimensions.get("w-b")!.y).toBeGreaterThan(dimensions.get("w-r")!.y);
    expect(dimensions.get("w-r")!.y).toBeGreaterThan(dimensions.get("w-p")!.y);
  });

  it("donne au cavalier une géométrie sculptée en volume", () => {
    const knight = createChessPieceModel("w", "n");
    const hasExtrudedHead = (() => {
      let found = false;
      knight.traverse((object) => {
        if (object instanceof THREE.Mesh && object.geometry instanceof THREE.ExtrudeGeometry) {
          found = true;
        }
      });
      return found;
    })();

    expect(hasExtrudedHead).toBe(true);
  });
});
