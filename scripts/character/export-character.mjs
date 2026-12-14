// Character chain, step 5: model + rig + motion → a real GLB file (public/models/b3-technician.glb) that Blender
// opens for the next pass (L3 Blender Factory) and the game loads at runtime (L4).  Usage: npm run export:character
import { mkdirSync, writeFileSync } from 'node:fs';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { buildB3Technician } from '../../src/characters/b3Technician.ts';

// Node has Blob but no FileReader: the exporter only needs readAsArrayBuffer / readAsDataURL.
globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) {
    blob.arrayBuffer().then((r) => {
      this.result = r;
      this.onloadend?.();
    });
  }
  readAsDataURL(blob) {
    blob.arrayBuffer().then((r) => {
      this.result = `data:${blob.type};base64,${Buffer.from(r).toString('base64')}`;
      this.onloadend?.();
    });
  }
};

const { root, clips } = buildB3Technician();
const glb = await new GLTFExporter().parseAsync(root, { binary: true, animations: clips });
mkdirSync('public/models', { recursive: true });
writeFileSync('public/models/b3-technician.glb', Buffer.from(glb));
// Same asset as glTF JSON (buffers embedded): for hosts that serve .json but not .glb (the published page).
const gltf = await new GLTFExporter().parseAsync(buildB3Technician().root, { binary: false, animations: clips });
writeFileSync('public/models/b3-technician.gltf.json', JSON.stringify(gltf));
console.log(`public/models/b3-technician.glb — ${(glb.byteLength / 1024).toFixed(1)} KB, clips: ${clips.map((c) => c.name).join(', ')}`);
