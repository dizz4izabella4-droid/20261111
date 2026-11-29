// Marionette strings: thin lines from far above down to the head, back, hands and knees.
// Usually invisible; now and then they fade in faintly for a few seconds with a glint running
// along them. The string of a part being dragged shows a little while it is held.
import * as THREE from 'three';

const SEGMENTS = 28;
const MAX_STRINGS = 8;

const vertex = /* glsl */ `
attribute float along;
attribute float sid;
attribute float weight;
varying float vAlong;
varying float vSid;
varying float vWeight;
void main() {
  vAlong = along; vSid = sid; vWeight = weight;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const fragment = /* glsl */ `
uniform vec3 color;
uniform float time;
varying float vAlong;
varying float vSid;
varying float vWeight;
void main() {
  // fade in just above the body, fade out towards the (unseen) control bar
  float a = smoothstep(0.0, 0.025, vAlong) * (1.0 - smoothstep(0.35, 0.95, vAlong));
  // a soft glint travelling up the string
  float g = fract(time * 0.22 + vSid * 0.37);
  float glint = exp(-pow((vAlong - g) * 9.0, 2.0));
  float alpha = vWeight * a * (0.55 + 0.9 * glint);
  if (alpha < 0.002) discard;
  gl_FragColor = vec4(color, alpha);
}`;

export class PuppetStrings {
  readonly object: THREE.LineSegments;
  private geometry = new THREE.BufferGeometry();
  private material: THREE.ShaderMaterial;
  private positions = new Float32Array(MAX_STRINGS * SEGMENTS * 2 * 3);
  private weights = new Float32Array(MAX_STRINGS * SEGMENTS * 2);
  private time = 0;
  /** 0..1 overall visibility of the "now and then" appearance */
  private level = 0;
  private phase: 'wait' | 'in' | 'hold' | 'out' = 'wait';
  private timer = 2 + Math.random() * 3;
  private peak = 0.3;
  private emphasis = new Float32Array(MAX_STRINGS);
  private focus = new Set<number>();
  enabled = true;
  /** height of the control bar above the floor (metres) */
  top = 3.3;

  constructor() {
    const along = new Float32Array(MAX_STRINGS * SEGMENTS * 2);
    const sid = new Float32Array(MAX_STRINGS * SEGMENTS * 2);
    for (let s = 0; s < MAX_STRINGS; s++) {
      for (let i = 0; i < SEGMENTS; i++) {
        const k = (s * SEGMENTS + i) * 2;
        along[k] = i / SEGMENTS;
        along[k + 1] = (i + 1) / SEGMENTS;
        sid[k] = sid[k + 1] = s;
      }
    }
    this.geometry.setAttribute('position', new THREE.BufferAttribute(this.positions, 3).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setAttribute('along', new THREE.BufferAttribute(along, 1));
    this.geometry.setAttribute('sid', new THREE.BufferAttribute(sid, 1));
    this.geometry.setAttribute('weight', new THREE.BufferAttribute(this.weights, 1).setUsage(THREE.DynamicDrawUsage));
    this.geometry.setDrawRange(0, 0);
    this.material = new THREE.ShaderMaterial({
      vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false,
      uniforms: { color: { value: new THREE.Color(0xdfe6f0) }, time: { value: 0 } },
    });
    this.object = new THREE.LineSegments(this.geometry, this.material);
    this.object.frustumCulled = false;
    this.object.renderOrder = 5;
  }

  setBackground(dark: boolean): void {
    (this.material.uniforms.color.value as THREE.Color).setHex(dark ? 0xdfe6f0 : 0x3a4150);
  }

  /** strings whose part is being dragged stay faintly visible */
  setFocus(indices: number[]): void {
    this.focus = new Set(indices);
  }

  /** advance the effect; returns true while something on screen changes */
  update(dt: number, attach: THREE.Vector3[]): boolean {
    this.time += dt;
    this.material.uniforms.time.value = this.time;
    this.advance(dt);
    const n = Math.min(MAX_STRINGS, attach.length);
    if (!n) {
      this.geometry.setDrawRange(0, 0);
      return false;
    }
    let cx = 0, cz = 0;
    for (const p of attach) { cx += p.x; cz += p.z; }
    cx /= attach.length; cz /= attach.length;
    let visible = false;
    for (let s = 0; s < n; s++) {
      const target = this.focus.has(s) ? 0.22 : 0;
      this.emphasis[s] += (target - this.emphasis[s]) * Math.min(1, dt * (target > this.emphasis[s] ? 8 : 2.5));
      const flicker = 0.75 + 0.25 * Math.sin(this.time * 1.7 + s * 2.1);
      const w = this.enabled ? Math.max(this.level * this.peak * flicker, this.emphasis[s]) : 0;
      if (w > 0.002) visible = true;
      const p = attach[s];
      // control bar: above the body, the strings converge slightly
      const top = new THREE.Vector3(cx + (p.x - cx) * 0.75, this.top, cz + (p.z - cz) * 0.75);
      for (let i = 0; i < SEGMENTS; i++) {
        for (let e = 0; e < 2; e++) {
          const t = (i + e) / SEGMENTS;
          const k = ((s * SEGMENTS + i) * 2 + e);
          // a faint sway, strongest midway
          const sway = Math.sin(Math.PI * t) * 0.006 * Math.sin(this.time * 1.3 + s * 1.9);
          this.positions[k * 3] = p.x + (top.x - p.x) * t + sway;
          this.positions[k * 3 + 1] = p.y + (top.y - p.y) * t;
          this.positions[k * 3 + 2] = p.z + (top.z - p.z) * t + sway * 0.6;
          this.weights[k] = w;
        }
      }
    }
    this.geometry.setDrawRange(0, n * SEGMENTS * 2);
    this.geometry.attributes.position.needsUpdate = true;
    this.geometry.attributes.weight.needsUpdate = true;
    this.object.visible = visible;
    return visible || this.phase !== 'wait';
  }

  private advance(dt: number): void {
    this.timer -= dt;
    switch (this.phase) {
      case 'wait':
        this.level = 0;
        if (this.timer <= 0) { this.phase = 'in'; this.timer = 0.9; this.peak = 0.3 + Math.random() * 0.18; }
        break;
      case 'in':
        this.level = 1 - Math.max(0, this.timer) / 0.9;
        if (this.timer <= 0) { this.phase = 'hold'; this.timer = 1.2 + Math.random() * 2; }
        break;
      case 'hold':
        this.level = 1;
        if (this.timer <= 0) { this.phase = 'out'; this.timer = 1.4; }
        break;
      case 'out':
        this.level = Math.max(0, this.timer) / 1.4;
        if (this.timer <= 0) { this.phase = 'wait'; this.timer = 5 + Math.random() * 7; }
        break;
    }
    this.level = this.level * this.level * (3 - 2 * this.level);
  }

  /** for checks: show at full strength now */
  flash(): void {
    this.phase = 'hold';
    this.timer = 3;
    this.peak = 0.42;
    this.level = 1;
  }
}
