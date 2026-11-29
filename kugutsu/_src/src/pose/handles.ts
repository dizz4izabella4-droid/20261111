// Grab points on the body for 「あやつる」: small markers drawn over the body; drag one to move that part.
import * as THREE from 'three';
import type { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { HANDLES, type HandleId } from './puppet';

export interface HandleCallbacks {
  select(id: HandleId | null): void;
  dragStart(id: HandleId, point: THREE.Vector3): void;
  drag(id: HandleId, target: THREE.Vector3): void;
  dragEnd(id: HandleId): void;
}

const COLOR = 0x46c3ff, SELECTED = 0xffc640, HOVER = 0x9fe2ff;

export class Handles {
  readonly group = new THREE.Group();
  private markers = new Map<HandleId, THREE.Mesh>();
  private hits = new Map<HandleId, THREE.Mesh>();
  private ray = new THREE.Raycaster();
  private plane = new THREE.Plane();
  private dragging: { id: HandleId; offset: THREE.Vector3; pointer: number } | null = null;
  private selected: HandleId | null = null;
  private hover: HandleId | null = null;
  enabled = true;

  constructor(private camera: THREE.Camera, private canvas: HTMLCanvasElement, private controls: OrbitControls, private cb: HandleCallbacks, private redraw: () => void) {
    const dot = new THREE.SphereGeometry(1, 16, 12);
    for (const id of HANDLES) {
      const big = id === 'hips' || id === 'chest' || id === 'head';
      const m = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ color: COLOR, depthTest: false, transparent: true, opacity: 0.85 }));
      m.scale.setScalar(big ? 0.028 : 0.022);
      m.renderOrder = 10;
      const ring = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ color: 0x0b1220, depthTest: false, transparent: true, opacity: 0.55, side: THREE.BackSide }));
      ring.scale.setScalar(1.35);
      ring.renderOrder = 9;
      m.add(ring);
      // larger invisible sphere so that fingers on a phone can catch it
      const hit = new THREE.Mesh(dot, new THREE.MeshBasicMaterial({ visible: false }));
      hit.scale.setScalar(big ? 0.07 : 0.06);
      this.group.add(m, hit);
      this.markers.set(id, m);
      this.hits.set(id, hit);
    }
    // capture phase so that the orbit controls do not also start rotating the camera
    canvas.addEventListener('pointerdown', (e) => this.down(e), { capture: true });
    canvas.addEventListener('pointermove', (e) => this.move(e));
    canvas.addEventListener('pointerup', (e) => this.up(e));
    canvas.addEventListener('pointercancel', (e) => this.up(e));
  }

  setVisible(on: boolean): void {
    this.group.visible = on;
    this.enabled = on;
    if (!on) this.canvas.style.cursor = '';
  }

  update(points: Map<HandleId, THREE.Vector3 | null>): void {
    for (const id of HANDLES) {
      const p = points.get(id);
      const m = this.markers.get(id)!, hit = this.hits.get(id)!;
      m.visible = hit.visible = !!p;
      if (p) { m.position.copy(p); hit.position.copy(p); }
      (m.material as THREE.MeshBasicMaterial).color.setHex(id === this.selected ? SELECTED : id === this.hover ? HOVER : COLOR);
    }
  }

  setSelected(id: HandleId | null): void {
    this.selected = id;
  }
  get isDragging(): boolean {
    return !!this.dragging;
  }

  private pick(e: PointerEvent): { id: HandleId; point: THREE.Vector3 } | null {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    let best: { id: HandleId; point: THREE.Vector3; d: number } | null = null;
    for (const [id, hit] of this.hits) {
      if (!this.markers.get(id)!.visible) continue;
      // nearest to the ray (not nearest to the camera) so that overlapping markers pick the one under the finger
      const c = hit.position;
      const t = Math.max(0, this.ray.ray.direction.dot(c.clone().sub(this.ray.ray.origin)));
      const d = this.ray.ray.at(t, new THREE.Vector3()).distanceTo(c);
      if (d <= hit.scale.x && (!best || d < best.d)) best = { id, point: c.clone(), d };
    }
    return best;
  }

  private rayPoint(e: PointerEvent): THREE.Vector3 | null {
    const r = this.canvas.getBoundingClientRect();
    this.ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1), this.camera);
    return this.ray.ray.intersectPlane(this.plane, new THREE.Vector3());
  }

  private down(e: PointerEvent): void {
    if (!this.enabled || this.dragging || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const hit = this.pick(e);
    if (!hit) return;
    e.stopImmediatePropagation();
    e.preventDefault();
    this.controls.enabled = false;
    // drag on the plane facing the camera through the grabbed point
    const n = new THREE.Vector3();
    this.camera.getWorldDirection(n);
    this.plane.setFromNormalAndCoplanarPoint(n, hit.point);
    const at = this.rayPoint(e) ?? hit.point.clone();
    this.dragging = { id: hit.id, offset: hit.point.clone().sub(at), pointer: e.pointerId };
    this.canvas.setPointerCapture(e.pointerId);
    this.selected = hit.id;
    this.cb.select(hit.id);
    this.cb.dragStart(hit.id, hit.point.clone());
    this.redraw();
  }

  private move(e: PointerEvent): void {
    if (!this.enabled) return;
    if (this.dragging && e.pointerId === this.dragging.pointer) {
      const p = this.rayPoint(e);
      if (p) this.cb.drag(this.dragging.id, p.add(this.dragging.offset));
      return;
    }
    if (e.pointerType !== 'mouse' || e.buttons) return;
    const h = this.pick(e)?.id ?? null;
    if (h !== this.hover) {
      this.hover = h;
      this.canvas.style.cursor = h ? 'grab' : '';
      this.redraw();
    }
  }

  private up(e: PointerEvent): void {
    if (!this.dragging || e.pointerId !== this.dragging.pointer) return;
    const id = this.dragging.id;
    this.dragging = null;
    this.controls.enabled = true;
    try { this.canvas.releasePointerCapture(e.pointerId); } catch { /* already released */ }
    this.cb.dragEnd(id);
    this.redraw();
  }
}
