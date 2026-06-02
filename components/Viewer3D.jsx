'use client';

import { Canvas } from '@react-three/fiber';
import { OrbitControls, Grid, ContactShadows } from '@react-three/drei';
import { useMemo } from 'react';
import * as THREE from 'three';

// All spec geometry is in millimetres. Convert to metres for sane three.js units.
const S = 0.001;

function Wall({ wall, y }) {
  const { x1, y1, x2, y2, thickness, height } = wall;
  const len = Math.hypot(x2 - x1, y2 - y1) * S;
  const t = thickness * S;
  const h = height * S;
  const cx = ((x1 + x2) / 2) * S;
  const cz = ((y1 + y2) / 2) * S;
  const angle = Math.atan2(y2 - y1, x2 - x1);

  return (
    <mesh position={[cx, y + h / 2, cz]} rotation={[0, -angle, 0]} castShadow receiveShadow>
      <boxGeometry args={[len, h, t]} />
      <meshStandardMaterial color="#ffffff" roughness={0.9} metalness={0.0} />
    </mesh>
  );
}

function Opening({ item, color, height, y }) {
  const h = height * S;
  return (
    <mesh position={[item.x * S, y + h / 2, item.y * S]}>
      <cylinderGeometry args={[(item.width * S) / 6, (item.width * S) / 6, h, 12]} />
      <meshStandardMaterial color={color} roughness={0.5} />
    </mesh>
  );
}

function RoomFloor({ room, color, y }) {
  const geom = useMemo(() => {
    const shape = new THREE.Shape();
    room.points.forEach(([x, py], i) => {
      if (i === 0) shape.moveTo(x * S, py * S);
      else shape.lineTo(x * S, py * S);
    });
    shape.closePath();
    const g = new THREE.ShapeGeometry(shape);
    g.rotateX(Math.PI / 2);
    return g;
  }, [room]);

  return (
    <mesh geometry={geom} position={[0, y + 0.002, 0]} receiveShadow>
      <meshStandardMaterial color={color} roughness={0.95} side={THREE.DoubleSide} />
    </mesh>
  );
}

const ROOM_COLORS = ['#fbe3e4', '#f7d2d4', '#fdeeef', '#f3c6c8', '#fce8e9', '#f9dadc'];

export default function Viewer3D({ spec, show, activeFloor }) {
  const center = useMemo(() => {
    if (!spec) return [0, 0];
    return [(spec.bounds.width / 2) * S, (spec.bounds.height / 2) * S];
  }, [spec]);

  if (!spec) return null;

  const levels = spec.levels || [];
  const visible = levels
    .map((lvl, i) => ({ lvl, i }))
    .filter(({ i }) => activeFloor == null || activeFloor === i);

  const totalH = levels.reduce((m, l) => Math.max(m, (l.baseElevation + l.floorHeight)), 3000) * S;
  const span = Math.max(spec.bounds.width, spec.bounds.height) * S;
  const camDist = span * 1.4 + totalH + 4;
  const target = [center[0], totalH / 2.5, center[1]];

  return (
    <Canvas shadows camera={{ position: [center[0] + camDist * 0.6, camDist * 0.8, center[1] + camDist * 0.6], fov: 45 }}>
      <color attach="background" args={['#f4f4f5']} />
      <ambientLight intensity={0.9} />
      <hemisphereLight args={['#ffffff', '#f0d8d9', 0.5]} />
      <directionalLight
        position={[span + 5, span + totalH + 9, span + 3]}
        intensity={1.0}
        castShadow
        shadow-mapSize={[2048, 2048]}
      />
      <directionalLight position={[-span, span + 4, -span]} intensity={0.35} />

      <Grid
        args={[200, 200]}
        cellSize={1}
        sectionSize={5}
        cellColor="#e6e6e6"
        sectionColor="#f1cdcf"
        fadeDistance={span * 4 + 30}
        infiniteGrid
        position={[0, 0, 0]}
      />

      <ContactShadows
        position={[center[0], 0.001, center[1]]}
        scale={span * 3 + 10}
        resolution={1024}
        blur={2.4}
        opacity={0.35}
        far={6}
        color="#7a1418"
      />

      {visible.map(({ lvl, i }) => {
        const y = lvl.baseElevation * S;
        return (
          <group key={'lvl' + i}>
            {show.rooms &&
              lvl.rooms.map((r, j) => (
                <RoomFloor key={'r' + j} room={r} y={y} color={ROOM_COLORS[(i + j) % ROOM_COLORS.length]} />
              ))}
            {show.walls && lvl.walls.map((w, j) => <Wall key={'w' + j} wall={w} y={y} />)}
            {show.openings &&
              lvl.doors.map((d, j) => <Opening key={'d' + j} item={d} y={y} color="#e11b22" height={2100} />)}
            {show.openings &&
              lvl.windows.map((w, j) => <Opening key={'win' + j} item={w} y={y} color="#f2898d" height={1500} />)}
          </group>
        );
      })}

      <OrbitControls target={target} makeDefault enableDamping />
    </Canvas>
  );
}
