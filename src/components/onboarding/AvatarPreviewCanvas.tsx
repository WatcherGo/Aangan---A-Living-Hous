import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HumanAppearanceTraits } from '../../types/family';
import { clampDeltaTime } from '../sandbox/voxel/voxelMath';
import { buildVoxelHuman, VoxelHumanRefs } from '../sandbox/voxel/voxelHumanBuilder';
import {
  claimSingleWebGLRenderer,
  createVoxelResourceTracker,
  getTargetPixelRatio,
  isPhoneDevice,
  isSoftwareWebGlRenderer,
  releaseAndDisposeRenderer,
} from '../sandbox/voxel/voxelMaterials';

interface AvatarPreviewCanvasProps {
  traits: HumanAppearanceTraits;
  memberLabel?: string;
}

function computePreviewFov(aspect: number): number {
  return THREE.MathUtils.clamp(38 + (1.0 - aspect) * 14, 34, 48);
}

export const AvatarPreviewCanvas: React.FC<AvatarPreviewCanvasProps> = ({
  traits,
  memberLabel,
}) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  const traitsRef = useRef<HumanAppearanceTraits>(traits);
  traitsRef.current = traits;
  const syncTraitsRef = useRef<((next: HumanAppearanceTraits) => void) | null>(null);

  useEffect(() => {
    syncTraitsRef.current?.(traits);
  }, [traits]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const isSoftwareGl = isSoftwareWebGlRenderer();
    const isPhone = isPhoneDevice();
    const reducedMotion =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !isSoftwareGl,
        powerPreference: isPhone ? 'default' : 'high-performance',
      });
    } catch {
      setContextLost(true);
      return;
    }

    claimSingleWebGLRenderer(renderer);
    setContextLost(false);

    const initW = Math.max(container.clientWidth, 1);
    const initH = Math.max(container.clientHeight, 1);
    renderer.setPixelRatio(getTargetPixelRatio(isSoftwareGl, isPhone));
    renderer.setSize(initW, initH);
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = isPhone ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;
    renderer.domElement.className =
      'w-full h-full block touch-none outline-none cursor-grab active:cursor-grabbing';
    renderer.domElement.setAttribute(
      'aria-label',
      memberLabel ? `3D preview for ${memberLabel}` : '3D character preview',
    );
    container.appendChild(renderer.domElement);

    let frameId = 0;
    let disposed = false;
    let contextPaused = false;

    const handleContextLost = (e: Event) => {
      e.preventDefault();
      if (disposed) return;
      contextPaused = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      setContextLost(true);
    };

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#d4deb3');
    scene.fog = new THREE.Fog('#d4deb3', 9, 20);

    let pmremGenerator = new THREE.PMREMGenerator(renderer);
    const buildRoomEnv = (pmrem: THREE.PMREMGenerator) => {
      const envScene = new RoomEnvironment();
      const rt = pmrem.fromScene(envScene, 0.04);
      envScene.dispose();
      return rt;
    };
    let envRT = buildRoomEnv(pmremGenerator);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.38;

    const initAspect = initW / initH;
    const camera = new THREE.PerspectiveCamera(
      computePreviewFov(initAspect),
      initAspect,
      0.1,
      30,
    );
    camera.position.set(0.95, 1.38, 3.35);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.target.set(0, 0.9, 0);
    controls.enablePan = false;
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.08;
    controls.minDistance = 2.4;
    controls.maxDistance = 4.8;
    controls.minPolarAngle = 0.6;
    controls.maxPolarAngle = 1.4;
    controls.update();

    const hemiLight = new THREE.HemisphereLight('#DCEEFF', '#8D7556', 0.78);
    scene.add(hemiLight);

    const dirLight = new THREE.DirectionalLight('#FFE8B5', 1.85);
    dirLight.position.set(-3.2, 5.8, 4.2);
    dirLight.castShadow = !isSoftwareGl;
    const shadowSize = isPhone ? 512 : 1024;
    dirLight.shadow.mapSize.set(shadowSize, shadowSize);
    dirLight.shadow.camera.left = -2.2;
    dirLight.shadow.camera.right = 2.2;
    dirLight.shadow.camera.top = 2.6;
    dirLight.shadow.camera.bottom = -1.2;
    dirLight.shadow.camera.near = 1;
    dirLight.shadow.camera.far = 14;
    dirLight.shadow.bias = -0.0008;
    dirLight.shadow.normalBias = 0.02;
    scene.add(dirLight);

    const tracker = createVoxelResourceTracker();

    // Warm pixel floor tile and rug pedestal under character
    const floorGeo = tracker.trackGeometry(new THREE.BoxGeometry(3.2, 0.14, 3.2));
    const floorMat = tracker.makeMat('#e6d8b8', { roughness: 0.92 });
    const floorMesh = new THREE.Mesh(floorGeo, floorMat);
    floorMesh.position.set(0, -0.07, 0);
    floorMesh.receiveShadow = true;
    scene.add(floorMesh);

    const rugBorderGeo = tracker.trackGeometry(new THREE.BoxGeometry(1.72, 0.06, 1.72));
    const rugBorderMat = tracker.makeMat('#9a2e22', { roughness: 0.95 });
    const rugBorderMesh = new THREE.Mesh(rugBorderGeo, rugBorderMat);
    rugBorderMesh.position.set(0, 0.03, 0);
    rugBorderMesh.receiveShadow = true;
    scene.add(rugBorderMesh);

    const rugCenterGeo = tracker.trackGeometry(new THREE.BoxGeometry(1.36, 0.07, 1.36));
    const rugCenterMat = tracker.makeMat('#d9822b', { roughness: 0.95 });
    const rugCenterMesh = new THREE.Mesh(rugCenterGeo, rugCenterMat);
    rugCenterMesh.position.set(0, 0.035, 0);
    rugCenterMesh.receiveShadow = true;
    scene.add(rugCenterMesh);

    const human: VoxelHumanRefs = buildVoxelHuman(tracker, traitsRef.current);
    human.rootGroup.position.set(0, 0.07, 0);
    scene.add(human.rootGroup);

    syncTraitsRef.current = (next: HumanAppearanceTraits) => {
      human.applyTraits(next);
    };

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (disposed || contextPaused) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      const aspect = w / h;
      camera.aspect = aspect;
      camera.fov = computePreviewFov(aspect);
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(getTargetPixelRatio(isSoftwareGl, isPhoneDevice()));
      renderer.setSize(w, h);
    };
    const resizeObserver = new ResizeObserver(handleResize);
    resizeObserver.observe(container);

    let lastTime = performance.now();
    let elapsed = 0;

    const handleVisibilityChange = () => {
      if (!document.hidden) {
        lastTime = performance.now();
        if (contextPaused) {
          const gl = renderer.getContext();
          if (gl && !gl.isContextLost()) {
            handleContextRestored();
          }
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);

    const afterDraw = (cb: () => void) => {
      if (disposed || contextPaused) return;
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || gl.isContextLost()) return;
      const sync = gl.fenceSync ? gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0) : null;
      gl.flush();
      const poll = () => {
        if (disposed || contextPaused) {
          if (sync && !gl.isContextLost()) gl.deleteSync(sync);
          return;
        }
        if (gl.isContextLost()) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed || contextPaused) return;
      const now = performance.now();
      const dt = clampDeltaTime((now - lastTime) / 1000);
      lastTime = now;
      if (!reducedMotion) {
        elapsed += dt;
      }

      human.update(elapsed, dt, reducedMotion);
      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };

    const handleContextRestored = () => {
      if (disposed) return;
      const gl = renderer.getContext();
      if (!gl || gl.isContextLost()) return;
      try {
        envRT.dispose();
        pmremGenerator.dispose();
        pmremGenerator = new THREE.PMREMGenerator(renderer);
        envRT = buildRoomEnv(pmremGenerator);
        scene.environment = envRT.texture;
        renderer.setPixelRatio(getTargetPixelRatio(isSoftwareGl, isPhoneDevice()));
        const w = Math.max(container.clientWidth, 1);
        const h = Math.max(container.clientHeight, 1);
        renderer.setSize(w, h);
      } catch {
        // Ignore PMREM restore errors
      }
      contextPaused = false;
      lastTime = performance.now();
      setContextLost(false);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    if (isSoftwareGl) {
      afterDraw(tick);
    } else {
      frameId = requestAnimationFrame(tick);
    }

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      syncTraitsRef.current = null;
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      scene.clear();
      controls.dispose();
      tracker.disposeAll();
      envRT.dispose();
      pmremGenerator.dispose();
      releaseAndDisposeRenderer(renderer);
    };
  }, [memberLabel]);

  return (
    <div className="w-full h-full relative overflow-hidden bg-[#d4deb3]">
      <div ref={mountRef} className="w-full h-full" />
      {contextLost && (
        <div
          role="alert"
          className="absolute inset-0 z-20 bg-[#d4deb3] flex flex-col items-center justify-center gap-2.5 p-4 text-center"
        >
          <span className="font-pixel-display text-[10px] text-[#1d1b18] uppercase leading-relaxed">
            {memberLabel ? `${memberLabel} — WEBGL PAUSED` : '3D PREVIEW PAUSED'}
          </span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="pixel-btn-primary min-h-[38px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[9px] text-[#1d1b18] cursor-pointer shadow-[2px_2px_0_#1d1b18] uppercase"
          >
            TAP TO RELOAD
          </button>
        </div>
      )}
    </div>
  );
};

