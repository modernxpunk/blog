import {
  AmbientLight,
  DirectionalLight,
  OrthographicCamera,
  Scene,
  SRGBColorSpace,
  TextureLoader,
  PCFShadowMap,
  WebGLRenderer,
} from 'three';
import painting from './assets/guardian-plume-stone.webp?url';
import trimPainting from './assets/guardian-carpal-stone.webp?url';
import { articulatedWing, plate } from './wing-rig';
import type { WingMotion } from '../desktop/wing-motion';

const view = { left: -540, top: -530, width: 1360, height: 1300 };

// Coordinates are relative to the original wing plate, shared by preview and bake.
export const wingViewport = {
  left: view.left / plate.width,
  top: view.top / plate.height,
  width: view.width / plate.width,
  aspect: view.width / view.height,
};

export async function wingRenderer() {
  const loader = new TextureLoader();
  const [texture, trim] = await Promise.all(
    [painting, trimPainting].map((url) => loader.loadAsync(url)),
  );
  trim.colorSpace = SRGBColorSpace;

  texture.colorSpace = SRGBColorSpace;
  let renderer: WebGLRenderer;
  try {
    renderer = new WebGLRenderer({ alpha: true, antialias: true });
  } catch {
    texture.dispose();
    trim.dispose();
    return;
  }
  texture.anisotropy = trim.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = PCFShadowMap;
  const scene = new Scene();
  const wings = [articulatedWing(texture, true, trim), articulatedWing(texture, false, trim)];
  const key = new DirectionalLight(0xe4e4ff, 3.2);
  key.position.set(-500, 800, 950);
  key.castShadow = true;
  Object.assign(key.shadow.camera, {
    left: -790,
    right: 790,
    top: 790,
    bottom: -790,
    near: 50,
    far: 2200,
  });
  key.shadow.mapSize.set(2048, 2048);
  key.shadow.normalBias = 1.1;
  key.shadow.bias = -0.00015;
  scene.add(new AmbientLight(0xf0edff, 1.02), key, ...wings.map((w) => w.mount));
  const rim = new DirectionalLight(0xffbb72, 2.4);
  rim.position.set(4, 2, 0.6);
  scene.add(rim);
  const camera = new OrthographicCamera(
    view.left,
    view.left + view.width,
    -view.top,
    -view.top - view.height,
    1,
    4000,
  );
  camera.position.z = 2000;
  const canvas = renderer.domElement;
  return {
    canvas,
    resize(width: number) {
      renderer.setSize(width, Math.round(width / wingViewport.aspect), false);
      renderer.render(scene, camera);
    },
    paint(id: WingMotion, phase: number, intensity = 1, amplitude = 1, playing = false) {
      for (const wing of wings) wing.paint(id, phase, intensity, amplitude, playing);
      renderer.render(scene, camera);
    },
    dispose() {
      wings.forEach((w) => w.dispose());
      texture.dispose();
      trim.dispose();
      renderer.dispose();
    },
  };
}

export async function wingMesh(rig: HTMLElement) {
  const slot = rig.querySelector<HTMLElement>('[data-limb="wing"] .articulation')!;
  const studio = await wingRenderer();
  if (!studio) return;
  const { canvas } = studio;
  Object.assign(canvas.style, {
    position: 'absolute',
    pointerEvents: 'none',
    left: 100 * wingViewport.left + '%',
    top: 100 * wingViewport.top + '%',
    width: 100 * wingViewport.width + '%',
    height: (100 * view.height) / plate.height + '%',
  });
  slot.append(canvas);
  slot.querySelector('img')!.style.visibility = 'hidden';
  function size() {
    studio!.resize(
      Math.ceil(slot.offsetWidth * wingViewport.width * Math.min(devicePixelRatio, 2)),
    );
  }
  const observer = new ResizeObserver(size);
  observer.observe(slot);
  size();
  return {
    paint: studio.paint,
    dispose() {
      observer.disconnect();
      studio.dispose();
      canvas.remove();
    },
  };
}
