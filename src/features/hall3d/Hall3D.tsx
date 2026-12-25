"use client";

import { Canvas, useFrame, useThree, type ThreeEvent } from "@react-three/fiber";
import { PerformanceMonitor } from "@react-three/drei";
import gsap from "gsap";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import * as THREE from "three";
import {
  CAMERA_FOV,
  baseAngles,
  clampLook,
  lookDirection,
  overviewPose,
  seatCameraPose,
  screenCenter,
  type Vec3,
} from "@/lib/camera-math";
import { floorY } from "@/lib/geometry";
import { seatColor } from "@/lib/seat-colors";
import type { HallDTO, SeatDTO } from "@/lib/types";

export interface Hall3DProps {
  hall: HallDTO;
  seats: SeatDTO[];
  selectedIds: number[];
  activeId: number | null;
  hoverId: number | null;
  onSeatClick: (id: number) => void;
  onSeatHover: (id: number | null) => void;
  onTransition?: (running: boolean) => void;
}

type Quality = "low" | "medium" | "high";
const ROOM_H = 9.5;

declare global {
  interface Window {
    __cp3d?: { position: Vec3; yaw: number; pitch: number; forward: Vec3; locked: boolean; seatId: number | null };
  }
}

/** چهارضلعی شیب‌دار روی کف: y = slope * z */
function slopedQuad(x0: number, x1: number, z0: number, z1: number, slope: number, lift = 0) {
  const g = new THREE.BufferGeometry();
  const v = new Float32Array([x0, slope * z0 + lift, z0, x1, slope * z0 + lift, z0, x1, slope * z1 + lift, z1, x0, slope * z1 + lift, z1]);
  g.setAttribute("position", new THREE.BufferAttribute(v, 3));
  g.setIndex([0, 2, 1, 0, 3, 2]);
  g.computeVertexNormals();
  return g;
}

function SlopedQuad({ x0, x1, z0, z1, slope, lift, color, shadow }: { x0: number; x1: number; z0: number; z1: number; slope: number; lift?: number; color: string; shadow?: boolean }) {
  const geo = useMemo(() => slopedQuad(x0, x1, z0, z1, slope, lift), [x0, x1, z0, z1, slope, lift]);
  useEffect(() => () => geo.dispose(), [geo]);
  return (
    <mesh geometry={geo} receiveShadow={shadow}>
      <meshStandardMaterial color={color} roughness={0.95} side={THREE.DoubleSide} />
    </mesh>
  );
}

function ScreenMesh({ hall }: { hall: HallDTO }) {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = Math.round(1024 * (hall.screenHeight / hall.screenWidth));
    const g = c.getContext("2d")!;
    const grad = g.createLinearGradient(0, 0, c.width, c.height);
    grad.addColorStop(0, "#c7d2fe");
    grad.addColorStop(0.5, "#f8fafc");
    grad.addColorStop(1, "#bae6fd");
    g.fillStyle = grad;
    g.fillRect(0, 0, c.width, c.height);
    g.fillStyle = "rgba(15,23,42,0.55)";
    g.font = "bold 72px sans-serif";
    g.textAlign = "center";
    g.fillText("CinemaPlus", c.width / 2, c.height / 2 + 24);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, [hall.screenHeight, hall.screenWidth]);
  useEffect(() => () => tex.dispose(), [tex]);
  const cy = hall.screenBottomY + hall.screenHeight / 2;
  return (
    <group position={[0, cy, hall.screenZ]}>
      <mesh position={[0, 0, -0.06]}>
        <boxGeometry args={[hall.screenWidth + 0.5, hall.screenHeight + 0.5, 0.08]} />
        <meshStandardMaterial color="#050507" />
      </mesh>
      <mesh>
        <planeGeometry args={[hall.screenWidth, hall.screenHeight]} />
        <meshBasicMaterial map={tex} toneMapped={false} />
      </mesh>
      <pointLight position={[0, 0, 2.5]} intensity={18} distance={26} color="#aab8ff" decay={1.6} />
    </group>
  );
}

function Room({ hall, halfW, lastZ, stage, shadows }: { hall: HallDTO; halfW: number; lastZ: number; stage: number; shadows: boolean }) {
  const z0 = hall.screenZ - 0.4;
  const z1 = lastZ + 2;
  const len = z1 - z0;
  const midZ = (z0 + z1) / 2;
  const midY = floorY(hall, midZ) + ROOM_H / 2 - 0.5;
  const aisleStrips = useMemo(() => {
    const cols = hall.cols;
    const x = (c: number) => {
      let sum = c * hall.seatPitchX;
      for (const a of hall.aisles) if (a.afterCol < c) sum += a.width;
      return sum;
    };
    const off = (x(1) + x(cols)) / 2;
    return hall.aisles.map((a) => {
      const l = x(a.afterCol) - off + hall.seatWidth / 2;
      const r = x(a.afterCol + 1) - off - hall.seatWidth / 2;
      return { x0: l, x1: r };
    });
  }, [hall]);
  const sconces = useMemo(() => {
    const out: number[] = [];
    for (let z = hall.firstRowZ; z < lastZ; z += 3.3) out.push(z);
    return out;
  }, [hall.firstRowZ, lastZ]);

  return (
    <group>
      <SlopedQuad x0={-halfW} x1={halfW} z0={z0} z1={z1} slope={hall.floorSlope} color="#1c1418" shadow={shadows} />
      {aisleStrips.map((a, i) => (
        <SlopedQuad key={i} x0={a.x0} x1={a.x1} z0={hall.firstRowZ - 1} z1={lastZ + 1} slope={hall.floorSlope} lift={0.012} color="#4a3524" />
      ))}
      {/* راهروی کنار دیوارها */}
      {[-1, 1].map((sgn) => (
        <SlopedQuad key={sgn} x0={sgn < 0 ? -halfW : halfW - 0.9} x1={sgn < 0 ? -halfW + 0.9 : halfW} z0={hall.firstRowZ - 1} z1={lastZ + 1} slope={hall.floorSlope} lift={0.012} color="#3a2a1f" />
      ))}
      {/* دیوارهای جانبی */}
      {[-1, 1].map((sgn) => (
        <mesh key={sgn} position={[sgn * (halfW + 0.1), midY, midZ]} receiveShadow={shadows}>
          <boxGeometry args={[0.2, ROOM_H, len]} />
          <meshStandardMaterial color="#17141f" roughness={0.9} />
        </mesh>
      ))}
      {/* دیوار پشت پرده و دیوار انتهایی */}
      <mesh position={[0, midY, z0 - 0.1]}>
        <boxGeometry args={[halfW * 2 + 0.4, ROOM_H, 0.2]} />
        <meshStandardMaterial color="#0d0c12" roughness={1} />
      </mesh>
      <mesh position={[0, midY, z1 + 0.1]}>
        <boxGeometry args={[halfW * 2 + 0.4, ROOM_H, 0.2]} />
        <meshStandardMaterial color="#17141f" roughness={0.9} />
      </mesh>
      {/* سقف */}
      <mesh position={[0, floorY(hall, midZ) + ROOM_H - 0.5, midZ]}>
        <boxGeometry args={[halfW * 2 + 0.4, 0.2, len]} />
        <meshStandardMaterial color="#0b0a10" roughness={1} />
      </mesh>
      {/* جزئیات: چراغ‌های دیواری (مرحله سوم بارگذاری) */}
      {stage >= 2 &&
        sconces.map((z) =>
          [-1, 1].map((sgn) => (
            <mesh key={`${z}${sgn}`} position={[sgn * (halfW - 0.05), floorY(hall, z) + 2.4, z]}>
              <boxGeometry args={[0.1, 0.5, 0.2]} />
              <meshStandardMaterial color="#ffd9a0" emissive="#ffb347" emissiveIntensity={1.4} />
            </mesh>
          )),
        )}
    </group>
  );
}

function SeatInstances({
  hall,
  seats,
  selected,
  activeId,
  hoverId,
  castShadow,
  onClick,
  onHover,
  locked,
}: {
  hall: HallDTO;
  seats: SeatDTO[];
  selected: Set<number>;
  activeId: number | null;
  hoverId: number | null;
  castShadow: boolean;
  onClick: (id: number) => void;
  onHover: (id: number | null) => void;
  locked: React.MutableRefObject<boolean>;
}) {
  const body = useRef<THREE.InstancedMesh>(null);
  const back = useRef<THREE.InstancedMesh>(null);
  const dummy = useMemo(() => new THREE.Object3D(), []);
  const tmp = useMemo(() => new THREE.Color(), []);
  const posKey = useMemo(() => seats.map((s) => `${s.x},${s.y},${s.z}`).join("|"), [seats]);

  useLayoutEffect(() => {
    const b = body.current;
    const k = back.current;
    if (!b || !k) return;
    seats.forEach((s, i) => {
      dummy.position.set(s.x, s.y + 0.25, s.z);
      dummy.updateMatrix();
      b.setMatrixAt(i, dummy.matrix);
      dummy.position.set(s.x, s.y + 0.7, s.z + 0.25);
      dummy.updateMatrix();
      k.setMatrixAt(i, dummy.matrix);
    });
    b.instanceMatrix.needsUpdate = true;
    k.instanceMatrix.needsUpdate = true;
    b.computeBoundingSphere();
    k.computeBoundingSphere();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [posKey, dummy]);

  // رنگ هر صندلی فقط روی Instance تغییر می‌کند (setColorAt)
  useLayoutEffect(() => {
    const b = body.current;
    const k = back.current;
    if (!b || !k) return;
    seats.forEach((s, i) => {
      tmp.set(seatColor(s, selected.has(s.id)));
      if (s.id === activeId) tmp.lerp(new THREE.Color("#ffffff"), 0.55);
      else if (s.id === hoverId) tmp.lerp(new THREE.Color("#fff3c4"), 0.4);
      b.setColorAt(i, tmp);
      k.setColorAt(i, tmp.clone().multiplyScalar(0.82));
    });
    if (b.instanceColor) b.instanceColor.needsUpdate = true;
    if (k.instanceColor) k.instanceColor.needsUpdate = true;
  }, [seats, selected, activeId, hoverId, tmp]);

  const handlers = {
    onClick: (e: ThreeEvent<MouseEvent>) => {
      e.stopPropagation();
      if (e.delta > 6 || locked.current || e.instanceId == null) return;
      const s = seats[e.instanceId];
      if (s) onClick(s.id);
    },
    onPointerMove: (e: ThreeEvent<PointerEvent>) => {
      e.stopPropagation();
      if (e.instanceId == null) return;
      const s = seats[e.instanceId];
      if (s && s.id !== hoverId) {
        onHover(s.id);
        document.body.style.cursor = "pointer";
      }
    },
    onPointerOut: () => {
      onHover(null);
      document.body.style.cursor = "";
    },
  };

  useEffect(() => () => void (document.body.style.cursor = ""), []);

  return (
    <group>
      <instancedMesh key={`b${seats.length}`} ref={body} args={[undefined, undefined, seats.length]} frustumCulled={false} castShadow={castShadow} receiveShadow {...handlers}>
        <boxGeometry args={[hall.seatWidth, 0.45, 0.5]} />
        <meshStandardMaterial roughness={0.7} metalness={0.05} />
      </instancedMesh>
      <instancedMesh key={`k${seats.length}`} ref={back} args={[undefined, undefined, seats.length]} frustumCulled={false} castShadow={castShadow} receiveShadow {...handlers}>
        <boxGeometry args={[hall.seatWidth, 0.55, 0.08]} />
        <meshStandardMaterial roughness={0.7} metalness={0.05} />
      </instancedMesh>
    </group>
  );
}

function CameraRig({
  pose,
  seatId,
  locked,
  onTransition,
}: {
  pose: { position: Vec3; target: Vec3 };
  seatId: number | null;
  locked: React.MutableRefObject<boolean>;
  onTransition?: (r: boolean) => void;
}) {
  const { camera, gl } = useThree();
  const st = useRef({
    px: pose.position[0], py: pose.position[1], pz: pose.position[2],
    tx: pose.target[0], ty: pose.target[1], tz: pose.target[2],
    yawOff: 0, pitchOff: 0,
  });
  const goal = useRef({ yaw: 0, pitch: 0 });
  const first = useRef(true);
  const poseKey = `${pose.position.join(",")}|${pose.target.join(",")}`;

  useEffect(() => {
    camera.rotation.order = "YXZ";
    if ("fov" in camera) {
      (camera as THREE.PerspectiveCamera).fov = CAMERA_FOV; // FOV ثابت
      camera.updateProjectionMatrix();
    }
  }, [camera]);

  useEffect(() => {
    const s = st.current;
    goal.current = { yaw: 0, pitch: 0 };
    if (first.current) {
      first.current = false;
      return;
    }
    locked.current = true; // قفل ورودی در حین انتقال
    onTransition?.(true);
    const tween = gsap.to(s, {
      px: pose.position[0], py: pose.position[1], pz: pose.position[2],
      tx: pose.target[0], ty: pose.target[1], tz: pose.target[2],
      yawOff: 0, pitchOff: 0,
      duration: 1.25,
      ease: "power3.inOut",
      onComplete: () => {
        locked.current = false;
        onTransition?.(false);
      },
    });
    return () => {
      tween.kill();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [poseKey]);

  useEffect(() => {
    const el = gl.domElement;
    el.style.touchAction = "none";
    let dragging = false;
    let lx = 0;
    let ly = 0;
    const down = (e: PointerEvent) => {
      if (locked.current) return;
      dragging = true;
      lx = e.clientX;
      ly = e.clientY;
    };
    const move = (e: PointerEvent) => {
      if (!dragging || locked.current) return;
      const k = 0.0045;
      const next = clampLook(goal.current.yaw + (e.clientX - lx) * k, goal.current.pitch + (e.clientY - ly) * k);
      goal.current = next;
      lx = e.clientX;
      ly = e.clientY;
    };
    const up = () => {
      dragging = false;
    };
    el.addEventListener("pointerdown", down);
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    return () => {
      el.removeEventListener("pointerdown", down);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
  }, [gl, locked]);

  useFrame((_, delta) => {
    const s = st.current;
    if (!locked.current) {
      const f = 1 - Math.exp(-delta * 9); // Damping
      s.yawOff += (goal.current.yaw - s.yawOff) * f;
      s.pitchOff += (goal.current.pitch - s.pitchOff) * f;
    }
    const base = baseAngles({ position: [s.px, s.py, s.pz], target: [s.tx, s.ty, s.tz] });
    const look = clampLook(s.yawOff, s.pitchOff);
    const yaw = base.yaw + look.yaw;
    const pitch = base.pitch + look.pitch;
    camera.position.set(s.px, s.py, s.pz);
    camera.rotation.set(pitch, yaw, 0, "YXZ");
    window.__cp3d = { position: [s.px, s.py, s.pz], yaw, pitch, forward: lookDirection(yaw, pitch), locked: locked.current, seatId };
  });
  return null;
}

function Scene(props: Hall3DProps & { stage: number; quality: Quality; shadowSize: number; locked: React.MutableRefObject<boolean> }) {
  const { hall, seats, selectedIds, activeId, hoverId, stage, quality, shadowSize, locked } = props;
  const lastZ = hall.firstRowZ + (hall.rows - 1) * hall.rowPitchZ;
  const halfSeats = useMemo(() => seats.reduce((m, s) => Math.max(m, Math.abs(s.x)), 0), [seats]);
  const halfW = Math.max(halfSeats + hall.seatPitchX / 2 + 1.4, hall.screenWidth / 2 + 1.4);
  const selected = useMemo(() => new Set(selectedIds), [selectedIds]);
  const activeSeat = useMemo(() => seats.find((s) => s.id === activeId) ?? null, [seats, activeId]);
  const pose = useMemo(
    () => (activeSeat ? seatCameraPose(activeSeat, hall) : overviewPose(hall, lastZ)),
    [activeSeat, hall, lastZ],
  );
  const shadows = quality !== "low" && stage >= 2;
  const spotTarget = useMemo(() => {
    const c = screenCenter({ screenBottomY: hall.screenBottomY, screenHeight: hall.screenHeight, screenZ: hall.screenZ });
    const o = new THREE.Object3D();
    o.position.set(c[0], c[1], c[2]);
    return o;
  }, [hall.screenBottomY, hall.screenHeight, hall.screenZ]);
  const midZ = (hall.firstRowZ + lastZ) / 2;

  return (
    <>
      <color attach="background" args={["#05060a"]} />
      <fog attach="fog" args={["#05060a", 28, 70]} />
      <ambientLight intensity={0.55} />
      <hemisphereLight args={["#8fa3ff", "#2a1c18", 0.45]} />
      <directionalLight
        position={[5, 12, midZ]}
        intensity={0.8}
        castShadow={shadows}
        shadow-mapSize={[shadowSize, shadowSize]}
        shadow-camera-left={-halfW - 2}
        shadow-camera-right={halfW + 2}
        shadow-camera-top={(lastZ - hall.firstRowZ) / 2 + 6}
        shadow-camera-bottom={-(lastZ - hall.firstRowZ) / 2 - 6}
        shadow-camera-near={1}
        shadow-camera-far={40}
        shadow-bias={-0.0006}
        shadow-radius={4}
      />
      <primitive object={spotTarget} />
      <spotLight
        position={[0, floorY(hall, lastZ) + ROOM_H - 1.2, lastZ + 1.5]}
        target={spotTarget}
        angle={0.2}
        penumbra={0.7}
        intensity={90}
        distance={60}
        color="#fff4dc"
        decay={1.4}
      />
      <Room hall={hall} halfW={halfW} lastZ={lastZ} stage={stage} shadows={shadows} />
      <ScreenMesh hall={hall} />
      {stage >= 1 && (
        <SeatInstances
          hall={hall}
          seats={seats}
          selected={selected}
          activeId={activeId}
          hoverId={hoverId}
          castShadow={shadows && quality === "high"}
          onClick={props.onSeatClick}
          onHover={props.onSeatHover}
          locked={locked}
        />
      )}
      <CameraRig pose={pose} seatId={activeId} locked={locked} onTransition={props.onTransition} />
    </>
  );
}

export default function Hall3D(props: Hall3DProps) {
  const [quality, setQuality] = useState<Quality>(() =>
    typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches ? "medium" : "high",
  );
  const [stage, setStage] = useState(0); // ۰: محیط، ۱: صندلی‌ها، ۲: سایه و جزئیات
  const locked = useRef(false);
  const isMobile = typeof window !== "undefined" && window.matchMedia("(max-width: 768px)").matches;
  const shadowSize = isMobile ? 1024 : 2048;

  useEffect(() => {
    const t1 = setTimeout(() => setStage(1), 80);
    const t2 = setTimeout(() => setStage(2), 900);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, []);

  const down = () => setQuality((q) => (q === "high" ? "medium" : "low"));
  const up = () => setQuality((q) => (q === "low" ? "medium" : "high"));

  return (
    <div className="relative h-full w-full" data-testid="hall3d" data-quality={quality} data-stage={stage}>
      <Canvas
        shadows
        dpr={quality === "low" ? 1 : quality === "medium" ? [1, 1.5] : [1, 2]}
        camera={{ fov: CAMERA_FOV, near: 0.1, far: 120, position: [0, 4, 24] }}
        gl={{ antialias: quality !== "low", powerPreference: "high-performance", preserveDrawingBuffer: true }}
      >
        <PerformanceMonitor onDecline={down} onIncline={up} onFallback={() => setQuality("low")} flipflops={3}>
          <Scene {...props} stage={stage} quality={quality} shadowSize={shadowSize} locked={locked} />
        </PerformanceMonitor>
      </Canvas>
      {stage < 1 && <div className="absolute inset-0 grid place-items-center bg-neutral-950 text-sm text-neutral-400">در حال ساخت سالن…</div>}
      <div className="pointer-events-none absolute bottom-2 left-2 rounded-md bg-black/50 px-2 py-1 text-[10px] text-neutral-300">
        کیفیت: {quality === "high" ? "بالا" : quality === "medium" ? "متوسط" : "کم"}
      </div>
    </div>
  );
}
