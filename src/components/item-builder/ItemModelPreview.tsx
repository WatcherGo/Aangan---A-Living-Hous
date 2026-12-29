import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { VoxelModelPart } from '../../types/itemCapture';
import {
  claimSingleWebGLRenderer,
  getTargetPixelRatio,
  isPhoneDevice,
  isSoftwareWebGlRenderer,
  releaseAndDisposeRenderer,
} from '../sandbox/voxel/voxelMaterials';
import { buildModelGroup } from '../sandbox/voxel/voxelModelBuilder';

interface ItemModelPreviewProps {
  parts: VoxelModelPart[];
}

export const ItemModelPreview: React.FC<ItemModelPreviewProps> = ({ parts }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const [contextLost, setContextLost] = useState(false);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || parts.length === 0) return;

    const softwareGl = isSoftwareWebGlRenderer();
    const isPhone = isPhoneDevice();
    const width = Math.max(container.clientWidth, 160);
    const height = Math.max(container.clientHeight, 180);

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({
        antialias: !softwareGl,
        alpha: false,
        powerPreference: 'default',
      });
    } catch {
      setContextLost(true);
      return;
    }

    claimSingleWebGLRenderer(renderer);
    setContextLost(false);

    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(getTargetPixelRatio(softwareGl, isPhone));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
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

    let pmrem = new THREE.PMREMGenerator(renderer);
    const buildRoomEnv = (pmremInst: THREE.PMREMGenerator) => {
      const envScene = new RoomEnvironment();
      const rt = pmremInst.fromScene(envScene, 0.04);
      envScene.dispose();
      return rt;
    };
    let envRT = buildRoomEnv(pmrem);
    scene.environment = envRT.texture;
    scene.environmentIntensity = 0.45;

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 20);
    camera.position.set(1.9, 1.45, 1.9);
    camera.lookAt(0, 0.42, 0);

    const keyLight = new THREE.DirectionalLight('#fff2d6', 1.8);
    keyLight.position.set(3, 5, 3);
    scene.add(keyLight);

    const hemiLight = new THREE.HemisphereLight('#dceeff', '#8d7556', 0.85);
    scene.add(hemiLight);

    const floorGeo = new THREE.PlaneGeometry(2.2, 2.2);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#c4cf9e',
      roughness: 0.92,
      metalness: 0,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    scene.add(floor);

    const built = buildModelGroup(parts);
    scene.add(built.object);

    let lastTime = performance.now();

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
      const dt = Math.min((now - lastTime) / 1000, 0.1);
      lastTime = now;
      built.object.rotation.y += dt * 0.65;
      renderer.render(scene, camera);
      if (softwareGl) {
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
        pmrem.dispose();
        pmrem = new THREE.PMREMGenerator(renderer);
        envRT = buildRoomEnv(pmrem);
        scene.environment = envRT.texture;
        renderer.setPixelRatio(getTargetPixelRatio(softwareGl, isPhoneDevice()));
        const w = Math.max(container.clientWidth, 1);
        const h = Math.max(container.clientHeight, 1);
        renderer.setSize(w, h, false);
      } catch {
        // Ignore PMREM restore errors
      }
      contextPaused = false;
      lastTime = performance.now();
      setContextLost(false);
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      tick();
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    tick();

    const resizeObserver = new ResizeObserver(() => {
      if (disposed || contextPaused) return;
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setPixelRatio(getTargetPixelRatio(softwareGl, isPhoneDevice()));
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      scene.clear();
      built.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      envRT.dispose();
      pmrem.dispose();
      releaseAndDisposeRenderer(renderer);
    };
  }, [parts]);

  return (
    <div className="w-full h-[210px] border-2 border-[#1d1b18] bg-[#d4deb3] overflow-hidden relative">
      <div ref={mountRef} className="w-full h-full" />
      {contextLost && (
        <div
          role="alert"
          className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-2.5 bg-[#d4deb3] p-4 text-center"
        >
          <span className="font-pixel-display text-[9px] text-[#1d1b18] uppercase leading-relaxed">
            3D PREVIEW PAUSED
          </span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="pixel-btn-primary min-h-[36px] px-3 border-2 border-[#1d1b18] font-pixel-display text-[8px] text-[#1d1b18] cursor-pointer shadow-[2px_2px_0_#1d1b18] uppercase"
          >
            TAP TO RELOAD
          </button>
        </div>
      )}
    </div>
  );
};

