import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// Pre-allocated math helpers outside render loop (Zero GC)
const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

interface ParticleMeta {
  angle: number;
  radius: number;
  speed: number;
  yBase: number;
  scale: number;
}

export function SanctuaryCrossScene({ className = '' }: { className?: string }) {
  const mountRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const isSoftwareGl = (() => {
      try {
        const testCanvas = document.createElement('canvas');
        const gl =
          testCanvas.getContext('webgl2') || testCanvas.getContext('webgl');
        if (!gl) return true;
        const ext = gl.getExtension('WEBGL_debug_renderer_info');
        const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
        const gpu = String(gl.getParameter(param));
        gl.getExtension('WEBGL_lose_context')?.loseContext();
        return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
      } catch {
        return true;
      }
    })();

    const width = container.clientWidth || 440;
    const height = container.clientHeight || 440;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.18;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(38, width / height, 0.1, 100);
    camera.position.set(0.22, 1.72, 5.75);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = !isSoftwareGl;
    controls.dampingFactor = 0.06;
    controls.enableZoom = false;
    controls.enablePan = false;
    controls.target.set(0, 1.56, 0);
    controls.minPolarAngle = Math.PI * 0.28;
    controls.maxPolarAngle = Math.PI * 0.6;

    // Balanced warm sanctuary gold & crimson studio lighting
    const hemiLight = new THREE.HemisphereLight(0xfff1c9, 0x2a0c1c, 1.25);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight(0xfff6dc, 2.7);
    keyLight.position.set(3.5, 6.5, 5.5);
    keyLight.castShadow = !isSoftwareGl;
    keyLight.shadow.mapSize.set(1024, 1024);
    keyLight.shadow.bias = -0.0005;
    keyLight.shadow.normalBias = 0.02;
    scene.add(keyLight);

    const rimLight = new THREE.PointLight(0xe11d48, 3.6, 16, 1.4);
    rimLight.position.set(-3.0, 3.2, -2.0);
    scene.add(rimLight);

    const frontGlow = new THREE.PointLight(0xfbbf24, 2.8, 12, 1.5);
    frontGlow.position.set(0.2, 1.9, 2.6);
    scene.add(frontGlow);

    // Procedural dark marble base texture
    const stoneCanvas = document.createElement('canvas');
    stoneCanvas.width = 256;
    stoneCanvas.height = 256;
    const sCtx = stoneCanvas.getContext('2d');
    if (sCtx) {
      sCtx.fillStyle = '#1f0b17';
      sCtx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 650; i++) {
        sCtx.fillStyle =
          i % 2 === 0 ? 'rgba(255,220,160,0.05)' : 'rgba(0,0,0,0.09)';
        sCtx.fillRect(Math.random() * 256, Math.random() * 256, 4, 2);
      }
    }
    const stoneTex = new THREE.CanvasTexture(stoneCanvas);
    stoneTex.colorSpace = THREE.SRGBColorSpace;
    stoneTex.anisotropy = renderer.capabilities.getMaxAnisotropy();

    const marbleMat = new THREE.MeshStandardMaterial({
      color: 0x260d1c,
      map: stoneTex,
      roughness: 0.72,
      metalness: 0.12,
    });

    const brushedGoldMat = new THREE.MeshPhysicalMaterial({
      color: 0xf7ca58,
      metalness: 0.94,
      roughness: 0.15,
      anisotropy: 0.8,
      clearcoat: 0.75,
      clearcoatRoughness: 0.14,
    });

    const burnishedBronzeMat = new THREE.MeshStandardMaterial({
      color: 0xb86d1c,
      metalness: 0.84,
      roughness: 0.34,
    });

    // Glossy ruby-crimson jewel material (safe on alpha: true canvas without dark transmission artifacts)
    const rubyJewelMat = new THREE.MeshPhysicalMaterial({
      color: 0xbe123c,
      emissive: 0x9f1239,
      emissiveIntensity: 0.72,
      metalness: 0.2,
      roughness: 0.08,
      clearcoat: 1.0,
      clearcoatRoughness: 0.05,
    });

    const monumentGroup = new THREE.Group();
    scene.add(monumentGroup);

    // 1-2: Slender octagonal stepped sanctuary plinth
    const step1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.95, 1.08, 0.16, 8),
      marbleMat
    );
    step1.position.y = 0.08;
    step1.receiveShadow = true;
    monumentGroup.add(step1);

    const step2 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.68, 0.78, 0.15, 8),
      marbleMat
    );
    step2.position.y = 0.235;
    step2.receiveShadow = true;
    monumentGroup.add(step2);

    // 3-4: Golden chalice collar + slender fluted shaft
    const collar = new THREE.Mesh(
      new THREE.TorusGeometry(0.42, 0.045, 16, 48),
      brushedGoldMat
    );
    collar.rotation.x = Math.PI / 2;
    collar.position.y = 0.32;
    monumentGroup.add(collar);

    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.11, 0.18, 0.62, 16),
      marbleMat
    );
    shaft.position.y = 0.63;
    shaft.castShadow = true;
    monumentGroup.add(shaft);

    const upperCollar = new THREE.Mesh(
      new THREE.TorusGeometry(0.16, 0.032, 14, 32),
      burnishedBronzeMat
    );
    upperCollar.rotation.x = Math.PI / 2;
    upperCollar.position.y = 0.94;
    monumentGroup.add(upperCollar);

    // 5-12: Sculpted Flared Coptic Orthodox Cross assembly
    const crossGroup = new THREE.Group();
    crossGroup.position.y = 2.02;
    monumentGroup.add(crossGroup);

    const extrudeOpts = {
      depth: 0.15,
      bevelEnabled: true,
      bevelThickness: 0.032,
      bevelSize: 0.026,
      bevelSegments: 4,
    };

    // Flared vertical arm (narrower at center, flaring gracefully at top & bottom)
    const vertShape = new THREE.Shape();
    vertShape.moveTo(-0.16, -0.98);
    vertShape.lineTo(0.16, -0.98);
    vertShape.lineTo(0.1, -0.14);
    vertShape.lineTo(0.1, 0.22);
    vertShape.lineTo(0.16, 0.98);
    vertShape.lineTo(-0.16, 0.98);
    vertShape.lineTo(-0.1, 0.22);
    vertShape.lineTo(-0.1, -0.14);
    vertShape.closePath();

    // Flared horizontal arm
    const horizShape = new THREE.Shape();
    horizShape.moveTo(-0.82, -0.15);
    horizShape.lineTo(-0.14, -0.095);
    horizShape.lineTo(0.14, -0.095);
    horizShape.lineTo(0.82, -0.15);
    horizShape.lineTo(0.82, 0.15);
    horizShape.lineTo(0.14, 0.095);
    horizShape.lineTo(-0.14, 0.095);
    horizShape.lineTo(-0.82, 0.15);
    horizShape.closePath();

    const vertBeam = new THREE.Mesh(
      new THREE.ExtrudeGeometry(vertShape, extrudeOpts),
      brushedGoldMat
    );
    vertBeam.position.z = -0.075;
    vertBeam.castShadow = true;
    crossGroup.add(vertBeam);

    const horizBeam = new THREE.Mesh(
      new THREE.ExtrudeGeometry(horizShape, extrudeOpts),
      brushedGoldMat
    );
    horizBeam.position.set(0, 0.12, -0.075);
    horizBeam.castShadow = true;
    crossGroup.add(horizBeam);

    // Classic Coptic Triple-Pearl Trefoil Finials (3 golden spheres at each of the 4 tips = 12 Apostles)
    const pearlGeo = new THREE.SphereGeometry(0.088, 20, 20);
    const pearlPositions: [number, number, number][] = [
      // Top trefoil
      [0, 1.12, 0],
      [-0.13, 1.03, 0],
      [0.13, 1.03, 0],
      // Bottom trefoil
      [0, -1.11, 0],
      [-0.13, -1.03, 0],
      [0.13, -1.03, 0],
      // Left trefoil
      [-0.95, 0.12, 0],
      [-0.87, 0.25, 0],
      [-0.87, -0.01, 0],
      // Right trefoil
      [0.95, 0.12, 0],
      [0.87, 0.25, 0],
      [0.87, -0.01, 0],
    ];
    for (const [px, py, pz] of pearlPositions) {
      const pearl = new THREE.Mesh(pearlGeo, brushedGoldMat);
      pearl.position.set(px, py, pz);
      crossGroup.add(pearl);
    }

    // Center diamond frame + radiant ruby jewel + golden filigree halo ring
    const bezelRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.22, 0.026, 16, 36),
      burnishedBronzeMat
    );
    bezelRing.position.set(0, 0.12, 0.085);
    crossGroup.add(bezelRing);

    const medallion = new THREE.Mesh(
      new THREE.OctahedronGeometry(0.185, 0),
      rubyJewelMat
    );
    medallion.position.set(0, 0.12, 0.09);
    medallion.scale.set(1, 1.12, 0.72);
    crossGroup.add(medallion);

    const haloRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.46, 0.024, 16, 64),
      brushedGoldMat
    );
    haloRing.position.set(0, 0.12, -0.01);
    crossGroup.add(haloRing);

    // Subtle procedural contact shadow under pedestal
    const shadowCanvas = document.createElement('canvas');
    shadowCanvas.width = 256;
    shadowCanvas.height = 256;
    const shCtx = shadowCanvas.getContext('2d');
    if (shCtx) {
      const grad = shCtx.createRadialGradient(128, 128, 12, 128, 128, 128);
      grad.addColorStop(0, 'rgba(0,0,0,0.48)');
      grad.addColorStop(1, 'rgba(0,0,0,0)');
      shCtx.fillStyle = grad;
      shCtx.fillRect(0, 0, 256, 256);
    }
    const shadowTex = new THREE.CanvasTexture(shadowCanvas);
    const groundShadow = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 3.2),
      new THREE.MeshBasicMaterial({
        map: shadowTex,
        transparent: true,
        depthWrite: false,
        opacity: 0.6,
      })
    );
    groundShadow.rotation.x = -Math.PI / 2;
    groundShadow.position.y = 0.01;
    monumentGroup.add(groundShadow);

    // Instanced golden incense light motes
    const particleCount = 44;
    const moteGeo = new THREE.OctahedronGeometry(0.028, 0);
    const moteMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xd97706,
      emissiveIntensity: 0.95,
      roughness: 0.2,
      metalness: 0.85,
    });
    const moteMesh = new THREE.InstancedMesh(moteGeo, moteMat, particleCount);
    moteMesh.frustumCulled = false;
    const metas: ParticleMeta[] = [];
    for (let i = 0; i < particleCount; i++) {
      metas.push({
        angle: (i / particleCount) * Math.PI * 2 + Math.random() * 0.5,
        radius: 0.85 + Math.random() * 1.25,
        speed: 0.2 + Math.random() * 0.35,
        yBase: Math.random() * 3.2,
        scale: 0.65 + Math.random() * 0.7,
      });
      _color.setHex(i % 3 === 0 ? 0xfef08a : 0xf5b749);
      moteMesh.setColorAt(i, _color);
    }
    if (moteMesh.instanceColor) moteMesh.instanceColor.needsUpdate = true;
    moteMesh.computeBoundingSphere();
    scene.add(moteMesh);

    if (!isSoftwareGl) {
      renderer.compile(scene, camera);
    }

    const handleResize = () => {
      if (!container) return;
      const w = container.clientWidth || 440;
      const h = container.clientHeight || 440;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const resizeObs = new ResizeObserver(handleResize);
    resizeObs.observe(container);

    let frameId = 0;
    let disposed = false;
    const clock = new THREE.Clock();

    function afterDraw(cb: () => void) {
      const gl = renderer.getContext() as WebGL2RenderingContext;
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) return;
        const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (state === gl.UNSIGNALED) {
          frameId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      frameId = window.setTimeout(poll, 5);
    }

    function tick() {
      if (disposed) return;
      const delta = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.getElapsedTime();

      if (!prefersReduced) {
        monumentGroup.rotation.y += delta * 0.24;
        haloRing.rotation.z = elapsed * 0.35;
      }

      for (let i = 0; i < particleCount; i++) {
        const m = metas[i];
        const y = prefersReduced
          ? m.yBase
          : ((m.yBase + elapsed * m.speed) % 3.4) + 0.15;
        const a = prefersReduced ? m.angle : m.angle + elapsed * 0.14;
        _dummy.position.set(
          Math.cos(a) * m.radius,
          y,
          Math.sin(a) * m.radius
        );
        _dummy.rotation.set(elapsed * 0.6, a, 0);
        _dummy.scale.setScalar(m.scale);
        _dummy.updateMatrix();
        moteMesh.setMatrixAt(i, _dummy.matrix);
      }
      moteMesh.instanceMatrix.needsUpdate = true;

      controls.update();
      renderer.render(scene, camera);

      if (isSoftwareGl) {
        afterDraw(tick);
      } else {
        frameId = requestAnimationFrame(tick);
      }
    }

    tick();

    return () => {
      disposed = true;
      cancelAnimationFrame(frameId);
      clearTimeout(frameId);
      resizeObs.disconnect();
      controls.dispose();
      stoneTex.dispose();
      shadowTex.dispose();
      pearlGeo.dispose();
      moteGeo.dispose();
      moteMat.dispose();
      marbleMat.dispose();
      brushedGoldMat.dispose();
      burnishedBronzeMat.dispose();
      rubyJewelMat.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className={`relative w-full h-full min-h-[340px] ${className}`}>
      <div
        ref={mountRef}
        className="w-full h-full min-h-[340px] cursor-grab active:cursor-grabbing"
        aria-label="نموذج ثلاثي الأبعاد تفاعلي للصليب المقدس لأسرة الجامعة"
      />
    </div>
  );
}
