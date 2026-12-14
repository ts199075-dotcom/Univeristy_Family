import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

const _dummy = new THREE.Object3D();

interface Intro3DSplashProps {
  onComplete: () => void;
}

export function Intro3DSplash({ onComplete }: Intro3DSplashProps) {
  const canvasHostRef = useRef<HTMLDivElement | null>(null);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    const duration = prefersReduced ? 700 : 5000;
    const exitTimer = window.setTimeout(() => setExiting(true), duration - 550);
    const doneTimer = window.setTimeout(() => onComplete(), duration);

    return () => {
      window.clearTimeout(exitTimer);
      window.clearTimeout(doneTimer);
    };
  }, [onComplete]);

  useEffect(() => {
    const container = canvasHostRef.current;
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

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: true,
      powerPreference: 'high-performance',
    });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.2;
    renderer.setPixelRatio(
      isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2)
    );
    renderer.setSize(width, height);
    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    scene.environment = pmremGenerator.fromScene(
      new RoomEnvironment(),
      0.04
    ).texture;
    pmremGenerator.dispose();

    const camera = new THREE.PerspectiveCamera(45, width / height, 0.1, 100);
    camera.position.set(0, 0.2, 7.2);

    const hemi = new THREE.HemisphereLight(0xfde68a, 0x2d0c1c, 1.1);
    scene.add(hemi);

    const key = new THREE.DirectionalLight(0xfff4d4, 2.4);
    key.position.set(3, 5, 5);
    scene.add(key);

    const crimsonRim = new THREE.PointLight(0xbe123c, 5.5, 22, 1.4);
    crimsonRim.position.set(-4, 1.5, -2);
    scene.add(crimsonRim);

    const goldCoreLight = new THREE.PointLight(0xf59e0b, 4.5, 18, 1.4);
    goldCoreLight.position.set(2.5, -1.2, 3);
    scene.add(goldCoreLight);

    const emblemGroup = new THREE.Group();
    scene.add(emblemGroup);

    const goldMat = new THREE.MeshPhysicalMaterial({
      color: 0xf5c451,
      metalness: 0.94,
      roughness: 0.14,
      clearcoat: 0.8,
      clearcoatRoughness: 0.12,
    });

    const rubyMat = new THREE.MeshPhysicalMaterial({
      color: 0x9f1239,
      emissive: 0x6d1d3a,
      emissiveIntensity: 0.55,
      metalness: 0.25,
      roughness: 0.15,
      clearcoat: 1.0,
    });

    // Orbital golden sanctuary rings
    const outerRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.55, 0.022, 16, 96),
      goldMat
    );
    emblemGroup.add(outerRing);

    const innerRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.95, 0.03, 16, 80),
      goldMat
    );
    innerRing.rotation.x = Math.PI * 0.22;
    emblemGroup.add(innerRing);

    const rubyRing = new THREE.Mesh(
      new THREE.TorusGeometry(1.42, 0.018, 12, 72),
      rubyMat
    );
    rubyRing.rotation.y = Math.PI * 0.28;
    emblemGroup.add(rubyRing);

    // Subtle glowing radial cross behind the 3D title
    const crossVert = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 1.4, 0.14),
      goldMat
    );
    const crossHoriz = new THREE.Mesh(
      new THREE.BoxGeometry(1.0, 0.14, 0.14),
      goldMat
    );
    crossHoriz.position.y = 0.18;
    const crossGroup = new THREE.Group();
    crossGroup.add(crossVert, crossHoriz);
    crossGroup.position.set(0, 0.95, -0.4);
    emblemGroup.add(crossGroup);

    // Floating sacred light sparks
    const count = 64;
    const starGeo = new THREE.OctahedronGeometry(0.036, 0);
    const starMat = new THREE.MeshStandardMaterial({
      color: 0xfde68a,
      emissive: 0xd97706,
      emissiveIntensity: 1.1,
      metalness: 0.85,
      roughness: 0.2,
    });
    const stars = new THREE.InstancedMesh(starGeo, starMat, count);
    stars.frustumCulled = false;

    const meta = Array.from({ length: count }, (_, i) => ({
      angle: (i / count) * Math.PI * 2,
      radius: 2.2 + (i % 7) * 0.48,
      yOffset: ((i % 9) - 4) * 0.55,
      speed: 0.25 + (i % 5) * 0.12,
      scale: 0.5 + (i % 4) * 0.28,
    }));
    stars.computeBoundingSphere();
    scene.add(stars);

    const onResize = () => {
      if (!container) return;
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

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
      const elapsed = clock.getElapsedTime();

      if (!prefersReduced) {
        const approach = Math.min(1, elapsed / 1.4);
        const eased = 1 - Math.pow(1 - approach, 3);
        camera.position.z = 7.4 - eased * 1.1;

        outerRing.rotation.z = elapsed * 0.32;
        outerRing.rotation.x = Math.sin(elapsed * 0.6) * 0.22;
        innerRing.rotation.y = elapsed * 0.48;
        rubyRing.rotation.x = -elapsed * 0.42;
        crossGroup.rotation.y = Math.sin(elapsed * 0.8) * 0.35;
      }

      for (let i = 0; i < count; i++) {
        const m = meta[i];
        const a = prefersReduced ? m.angle : m.angle + elapsed * m.speed;
        _dummy.position.set(
          Math.cos(a) * m.radius,
          m.yOffset + (prefersReduced ? 0 : Math.sin(elapsed + i) * 0.18),
          Math.sin(a) * m.radius * 0.55 - 0.6
        );
        _dummy.rotation.set(elapsed * 0.5, a, 0);
        _dummy.scale.setScalar(m.scale);
        _dummy.updateMatrix();
        stars.setMatrixAt(i, _dummy.matrix);
      }
      stars.instanceMatrix.needsUpdate = true;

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
      window.removeEventListener('resize', onResize);
      goldMat.dispose();
      rubyMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      renderer.dispose();
    };
  }, []);

  const handleSkip = () => {
    setExiting(true);
    window.setTimeout(onComplete, 320);
  };

  return (
    <AnimatePresence>
      <motion.div
        key="university-family-3d-intro"
        initial={{ opacity: 1 }}
        animate={{ opacity: exiting ? 0 : 1, scale: exiting ? 1.03 : 1 }}
        transition={{ duration: 0.5, ease: 'easeInOut' }}
        className="fixed inset-0 z-[100] flex flex-col items-center justify-center overflow-hidden bg-[radial-gradient(ellipse_at_center,#3B0D20_0%,#180814_48%,#07050A_100%)] text-white select-none"
      >
        {/* 3D WebGL Background Stage */}
        <div
          ref={canvasHostRef}
          aria-hidden="true"
          className="absolute inset-0 w-full h-full"
        />

        {/* Center 3D Perspective Typography */}
        <div
          className="relative z-10 flex flex-col items-center text-center px-6"
          style={{ perspective: '1200px' }}
        >
          <motion.div
            initial={{ opacity: 0, rotateX: 38, z: -240, y: 28, scale: 0.82 }}
            animate={{ opacity: 1, rotateX: 0, z: 0, y: 0, scale: 1 }}
            transition={{ duration: 0.95, ease: [0.22, 1, 0.36, 1] }}
            style={{ transformStyle: 'preserve-3d' }}
            className="mt-24 sm:mt-28"
          >
            <p className="text-xs sm:text-sm font-semibold tracking-wide text-amber-200/90 mb-3">
              كنيسة رئيس الملائكة الجليل ميخائيل والأمير تادرس الشطبي
            </p>

            <h1
              dir="ltr"
              className="font-display-en text-4xl sm:text-6xl md:text-7xl font-black tracking-tight text-transparent bg-clip-text bg-gradient-to-b from-[#FFF7DB] via-[#F5C451] to-[#C2781A]"
              style={{
                textShadow:
                  '0 8px 30px rgba(245, 183, 73, 0.32), 0 2px 0 rgba(109, 29, 58, 0.8)',
              }}
            >
              University Family
            </h1>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, rotateX: -24, y: 18 }}
            animate={{ opacity: 1, rotateX: 0, y: 0 }}
            transition={{ duration: 0.75, delay: 0.38, ease: [0.22, 1, 0.36, 1] }}
            className="mt-4 space-y-1.5"
          >
            <div className="font-display-ar text-2xl sm:text-3xl font-bold text-white drop-shadow">
              أسرة الجامعة
            </div>
            <p className="text-xs sm:text-sm text-amber-100/80">
              هدفنا هو المسيح — أسرة واحدة بالمحبة والخدمة
            </p>
          </motion.div>

          {/* Animated golden reveal bar */}
          <div className="mt-8 w-44 h-0.5 rounded-full bg-white/15 overflow-hidden">
            <motion.div
              initial={{ x: '-100%' }}
              animate={{ x: '0%' }}
              transition={{ duration: 4.5, ease: 'easeInOut' }}
              className="h-full w-full bg-gradient-to-r from-amber-500 via-amber-200 to-amber-500"
            />
          </div>
        </div>

        {/* Clean minimal skip button */}
        <button
          type="button"
          onClick={handleSkip}
          className="relative z-10 mt-8 px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 border border-amber-300/30 text-xs font-semibold text-amber-100 transition-colors cursor-pointer"
        >
          تخطي الدخول
        </button>
      </motion.div>
    </AnimatePresence>
  );
}
