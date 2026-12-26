import React, { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { VoxelModelPart } from '../../types/itemCapture';
import { buildModelGroup } from '../sandbox/voxel/voxelModelBuilder';

interface ItemModelPreviewProps {
  parts: VoxelModelPart[];
}

function isSoftwareWebGl(): boolean {
  try {
    const gl = document.createElement('canvas').getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const gpu = String(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export const ItemModelPreview: React.FC<ItemModelPreviewProps> = ({ parts }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container || parts.length === 0) return;

    const softwareGl = isSoftwareWebGl();
    const width = Math.max(container.clientWidth, 160);
    const height = Math.max(container.clientHeight, 180);

    const renderer = new THREE.WebGLRenderer({
      antialias: !softwareGl,
      alpha: false,
      powerPreference: 'default',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    renderer.setPixelRatio(softwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    renderer.domElement.style.display = 'block';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#d4deb3');

    const pmrem = new THREE.PMREMGenerator(renderer);
    const envRT = pmrem.fromScene(new RoomEnvironment(), 0.04);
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

    let frameId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const afterDraw = (cb: () => void) => {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          gl.deleteSync(sync);
          return;
        }
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    };

    const tick = () => {
      if (disposed) return;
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

    tick();

    const resizeObserver = new ResizeObserver(() => {
      const w = Math.max(container.clientWidth, 1);
      const h = Math.max(container.clientHeight, 1);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h, false);
    });
    resizeObserver.observe(container);

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObserver.disconnect();
      built.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      envRT.dispose();
      pmrem.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [parts]);

  return (
    <div
      ref={mountRef}
      className="w-full h-[210px] border-2 border-[#1d1b18] bg-[#d4deb3] overflow-hidden"
    />
  );
};
