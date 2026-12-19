// Gerstner-wave ocean with analytic wake, crest foam, sky-cube reflection, sun glitter and distance detail normals.
import * as THREE from 'three';
import { clamp, damp, smoothstep, TAU } from '../core/utils.js';

export const WAVE = {
  L: [118, 71, 44, 27], A: [1.0, 0.58, 0.32, 0.17], Q: [0.55, 0.52, 0.45, 0.38], ANG: [0.0, 0.58, -0.44, 1.0], PH: [0.0, 1.7, 4.1, 2.6], SPD: 1.35,
};

const OCEAN_VERT = /* glsl */`
precision highp float;
uniform float uTime, uAmp, uChop;
uniform vec2 uCenter, uWindDir;
varying vec3 vWorld; varying vec3 vNormal; varying float vCrest; varying float vHeight;
const float WL[4] = float[4](118.0, 71.0, 44.0, 27.0);
const float WA[4] = float[4](1.0, 0.58, 0.32, 0.17);
const float WQ[4] = float[4](0.55, 0.52, 0.45, 0.38);
const float WANG[4] = float[4](0.0, 0.58, -0.44, 1.0);
const float WPH[4] = float[4](0.0, 1.7, 4.1, 2.6);
vec2 rot(vec2 d, float a) { float c = cos(a), s = sin(a); return vec2(d.x * c - d.y * s, d.x * s + d.y * c); }
void main() {
  vec2 wxz = position.xz + uCenter;
  float h = 0.0; vec2 shift = vec2(0.0); vec3 n = vec3(0.0, 1.0, 0.0); float crest = 0.0;
  for (int i = 0; i < 4; i++) {
    float k = 6.2831853 / WL[i];
    vec2 d = rot(uWindDir, WANG[i]);
    float om = sqrt(9.81 * k) * 1.35;
    float A = uAmp * WA[i];
    float ph = k * dot(d, wxz) - om * uTime + WPH[i];
    float s = sin(ph), c = cos(ph);
    h += A * s;
    shift += d * (uChop * WQ[i] * A * c);
    float kA = k * A;
    n.xz -= d * (kA * c);
    crest += WA[i] * s;
  }
  vec3 wp = vec3(wxz.x + shift.x, h, wxz.y + shift.y);
  vWorld = wp; vNormal = normalize(n); vCrest = crest; vHeight = h;
  gl_Position = projectionMatrix * viewMatrix * vec4(wp, 1.0);
}
`;

const OCEAN_FRAG = /* glsl */`
precision highp float;
uniform samplerCube uEnvCube;
uniform sampler2D uNoise;
uniform vec3 uCamPos, uSunDir, uSunColor, uFogColor, uAmbient, uDeep, uShallow;
uniform float uTime, uAmp, uStorm, uRain, uFogDensity, uSpec, uWake, uFlash, uChop;
uniform vec2 uShipPos, uShipFwd;
varying vec3 vWorld; varying vec3 vNormal; varying float vCrest; varying float vHeight;

vec2 gradR(vec2 uv, float e) { float a = texture2D(uNoise, uv + vec2(e, 0.0)).r; float b = texture2D(uNoise, uv - vec2(e, 0.0)).r; float c = texture2D(uNoise, uv + vec2(0.0, e)).r; float d = texture2D(uNoise, uv - vec2(0.0, e)).r; return vec2(a - b, c - d) / (2.0 * e); }
vec2 gradG(vec2 uv, float e) { float a = texture2D(uNoise, uv + vec2(e, 0.0)).g; float b = texture2D(uNoise, uv - vec2(e, 0.0)).g; float c = texture2D(uNoise, uv + vec2(0.0, e)).g; float d = texture2D(uNoise, uv - vec2(0.0, e)).g; return vec2(a - b, c - d) / (2.0 * e); }
vec2 gradB(vec2 uv, float e) { float a = texture2D(uNoise, uv + vec2(e, 0.0)).b; float b = texture2D(uNoise, uv - vec2(e, 0.0)).b; float c = texture2D(uNoise, uv + vec2(0.0, e)).b; float d = texture2D(uNoise, uv - vec2(0.0, e)).b; return vec2(a - b, c - d) / (2.0 * e); }

void main() {
  vec2 p = vWorld.xz;
  float t = uTime;
  float dist = length(uCamPos - vWorld);
  vec3 V = (uCamPos - vWorld) / max(dist, 0.001);
  float detailAtt = 1.0 / (1.0 + dist * 0.0042);
  float ampF = 0.35 + clamp(uAmp, 0.15, 2.0) * 0.55;

  // multi-scale ripple gradients (3 noise channels, different speeds/directions)
  vec2 uv1 = p * 0.0125 + vec2(0.030, 0.012) * t;
  vec2 uv2 = p * 0.034 + vec2(-0.022, 0.041) * t;
  vec2 uv3 = p * 0.095 + vec2(0.055, -0.046) * t;
  vec2 g1 = gradR(uv1, 0.0035);
  vec2 g2 = gradG(uv2, 0.0045);
  vec2 g3 = gradB(uv3, 0.006);
  float windRot = sin(t * 0.17) * 0.25;
  vec2 g = g1 * 0.15 + g2 * 0.085 * (1.0 / (1.0 + dist * 0.004)) + g3 * 0.04 * (1.0 / (1.0 + dist * 0.012));
  g *= detailAtt * ampF * (0.62 + uStorm * 0.8 + uRain * 0.3);
  vec3 N = normalize(vec3(vNormal.x - g.x, vNormal.y, vNormal.z - g.y));

  float NdV = clamp(dot(N, V), 0.0, 1.0);
  float fres = 0.022 + 0.978 * pow(1.0 - NdV, 5.0);
  vec3 R = reflect(-V, N);
  R.y = abs(R.y) + 0.015;
  R = normalize(R);
  vec3 refl = min(texture(uEnvCube, R).rgb, vec3(1.7)) * 1.08;

  // foam / turbulence noise
  float nf = texture2D(uNoise, p * 0.019 + vec2(t * 0.011, -t * 0.008)).a;
  float nf2 = texture2D(uNoise, p * 0.071 - vec2(t * 0.017, t * 0.012)).a;
  float nf3 = texture2D(uNoise, p * 0.21 + vec2(t * 0.03, t * 0.02)).a;

  // water body with subsurface scatter on crests
  float hN = clamp(vCrest * 0.5, -1.0, 1.0);
  vec3 body = mix(uDeep, uShallow, clamp(0.22 + hN * 0.32 + (nf - 0.5) * 0.25, 0.0, 1.0));
  float sss = pow(clamp(dot(V, -uSunDir) * 0.5 + 0.5, 0.0, 1.0), 3.0) * clamp(vCrest * 0.45 + 0.15, 0.0, 1.0);
  body += uShallow * uSunColor * sss * 0.55;
  vec3 col = mix(body, refl, clamp(fres * 0.92 + 0.025, 0.0, 0.9));

  // sun glitter
  vec3 H = normalize(uSunDir + V);
  float nh = max(dot(N, H), 0.0);
  float spec = pow(nh, 520.0) * 7.0 + pow(nh, 70.0) * 0.38 + pow(nh, 14.0) * 0.05;
  col += uSunColor * spec * uSpec;

  // ---------------- foam
  float foam = 0.0;
  // whitecaps on steep crests
  float crestMask = smoothstep(0.6, 1.3, vCrest * 0.72 + (nf * 0.55 + nf2 * 0.45 - 0.34) * 1.6 + uStorm * 0.62 * (nf2 - 0.12));
  float capAmt = smoothstep(0.42, 1.25, uAmp) * (0.42 + uStorm * 1.05);
  foam += crestMask * capAmt;

  // wake (analytic, in ship-local coordinates)
  if (uWake > 0.005) {
    vec2 rel = vWorld.xz - uShipPos;
    float u = dot(rel, uShipFwd);
    float v = dot(rel, vec2(-uShipFwd.y, uShipFwd.x));
    float av = abs(v);
    float behind = -u - 92.0;
    float bpos = max(behind, 0.0);
    float trailW = 10.5 + bpos * 0.08;
    float trailShape = smoothstep(trailW, trailW * 0.22, av) * smoothstep(-38.0, 6.0, behind);
    float trailDecay = exp(-bpos / 280.0) * smoothstep(-60.0, 30.0, behind);
    float churn = 0.62 + 0.38 * sin(v * 0.32 + behind * 0.13 + t * 2.4);
    float trailN = texture2D(uNoise, vec2(v * 0.026, (u) * 0.017 - t * 0.16)).a;
    float trail = trailShape * trailDecay * (0.42 + 0.72 * trailN) * churn;

    float sBow = 92.0 - u;
    float armC = max(sBow, 0.0) * 0.354;
    float armW = 2.8 + max(sBow, 0.0) * 0.024;
    float arm = exp(-pow((av - armC) / armW, 2.0)) * smoothstep(4.0, 22.0, sBow) * exp(-max(sBow, 0.0) / 480.0);
    float arm2 = exp(-pow((av - armC * 0.52) / (armW * 1.9), 2.0)) * smoothstep(16.0, 60.0, sBow) * exp(-max(sBow, 0.0) / 300.0) * 0.45;
    float armN = texture2D(uNoise, vec2(v * 0.04, u * 0.03 + t * 0.05)).a;

    float hullSide = smoothstep(10.5, 14.0, av) * smoothstep(20.0, 15.0, av) * smoothstep(-98.0, -86.0, u) * smoothstep(99.0, 86.0, u);
    float bowWave = exp(-pow((u - 89.0) / 11.0, 2.0)) * smoothstep(25.0, 5.0, av);
    float sternFoam = smoothstep(60.0, 0.0, abs(behind - 4.0)) * smoothstep(21.0, 8.0, av);

    float wfoam = trail * 1.35 + (arm + arm2) * (0.55 + 0.6 * armN) * 0.95 + bowWave * 0.75 * (0.55 + 0.6 * nf3) + hullSide * 0.5 * (0.35 + 0.65 * nf2) + sternFoam * 0.85 * (0.45 + 0.55 * nf3);
    foam += clamp(wfoam, 0.0, 1.6) * uWake * (0.72 + 0.28 * (1.0 - uStorm * 0.5));
  }
  foam = clamp(foam, 0.0, 1.0);
  foam *= smoothstep(0.12, 0.55, nf2 + foam * 0.3);
  vec3 foamCol = vec3(0.84, 0.89, 0.93) * (uAmbient * 1.15 + uSunColor * (0.26 + 0.5 * max(dot(N, uSunDir), 0.0)));
  col = mix(col, foamCol, foam * 0.93);

  // lightning shimmer on water
  col += vec3(0.42, 0.5, 0.7) * uFlash * 0.30 * (0.3 + fres);

  // fog
  float fogF = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
  col = mix(col, uFogColor, clamp(fogF, 0.0, 1.0));
  gl_FragColor = vec4(max(col, 0.0), 1.0);
}
`;

function buildRadialDisc(quality) {
  const segs = quality >= 2 ? 160 : quality >= 1 ? 128 : 96;
  const radii = [];
  let r = 0, dr = 3.2;
  const n1 = 70, n2 = 62, n3 = 36;
  for (let i = 0; i < n1; i++) { r += dr; dr *= 1.014; radii.push(r); }
  dr *= 1.02;
  for (let i = 0; i < n2; i++) { r += dr; dr *= 1.052; radii.push(r); }
  dr *= 1.0;
  for (let i = 0; i < n3; i++) { r += dr; dr *= 1.068; radii.push(r); }
  const rings = radii.length;
  const verts = new Float32Array((1 + rings * segs) * 3);
  // center vertex
  verts[0] = 0; verts[1] = 0; verts[2] = 0;
  for (let i = 0; i < rings; i++) for (let s = 0; s < segs; s++) {
    const a = (s / segs) * TAU; const idx = (1 + i * segs + s) * 3;
    verts[idx] = Math.cos(a) * radii[i]; verts[idx + 1] = 0; verts[idx + 2] = Math.sin(a) * radii[i];
  }
  const idxArr = [];
  for (let s = 0; s < segs; s++) { const a = 1 + s, b = 1 + ((s + 1) % segs); idxArr.push(0, b, a); }
  for (let i = 0; i < rings - 1; i++) for (let s = 0; s < segs; s++) {
    const a = 1 + i * segs + s, b = 1 + i * segs + ((s + 1) % segs), c = 1 + (i + 1) * segs + s, d = 1 + (i + 1) * segs + ((s + 1) % segs);
    idxArr.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(verts, 3));
  g.setIndex(idxArr);
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
  return g;
}

export class Ocean {
  constructor(scene, noiseTex, quality = 2) {
    this.scene = scene;
    this.windDir = new THREE.Vector2(0.42, -0.91).normalize();
    this.uniforms = {
      uTime: { value: 0 }, uAmp: { value: 0.16 }, uChop: { value: 0.85 }, uStorm: { value: 0 }, uRain: { value: 0 },
      uCenter: { value: new THREE.Vector2() }, uWindDir: { value: this.windDir.clone() },
      uEnvCube: { value: null }, uNoise: { value: noiseTex },
      uCamPos: { value: new THREE.Vector3() }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunColor: { value: new THREE.Color(1, 1, 1) },
      uFogColor: { value: new THREE.Color(0.6, 0.7, 0.8) }, uAmbient: { value: new THREE.Color(0.5, 0.55, 0.65) },
      uDeep: { value: new THREE.Color().setRGB(0.008, 0.035, 0.05) }, uShallow: { value: new THREE.Color().setRGB(0.025, 0.11, 0.11) },
      uFogDensity: { value: 0.00012 }, uSpec: { value: 1.0 }, uWake: { value: 0 }, uFlash: { value: 0 },
      uShipPos: { value: new THREE.Vector2() }, uShipFwd: { value: new THREE.Vector2(1, 0) },
    };
    const mat = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: OCEAN_VERT, fragmentShader: OCEAN_FRAG, side: THREE.FrontSide, fog: false });
    this.mesh = new THREE.Mesh(buildRadialDisc(quality), mat);
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.renderOrder = 1;
    scene.add(this.mesh);
    this.time = 0;
    this.cur = { amp: 0.1, storm: 0, rain: 0, wake: 0, chop: 0.62, spec: 1 };
    this.target = { ...this.cur };
    this.mode = 'harbor';
    this.colors = { deep: new THREE.Color().setRGB(0.008, 0.035, 0.05), shallow: new THREE.Color().setRGB(0.025, 0.11, 0.11) };
    this.fogDensity = 0.00012;
  }

  setEnv(cubeTex) { this.uniforms.uEnvCube.value = cubeTex; }
  setQuality(q) { const g = buildRadialDisc(q); this.mesh.geometry.dispose(); this.mesh.geometry = g; }
  setState(s) { for (const k in s) if (k in this.target) this.target[k] = s[k]; }
  setSeaState(s) { this.setState(s); }
  setMode(mode) { this.mode = mode; }

  heightAt(x, z) {
    const amp = this.cur.amp, t = this.time, wx = this.windDir.x, wz = this.windDir.y;
    let h = 0;
    for (let i = 0; i < 4; i++) {
      const k = TAU / WAVE.L[i]; const om = Math.sqrt(9.81 * k) * WAVE.SPD;
      const ca = Math.cos(WAVE.ANG[i]), sa = Math.sin(WAVE.ANG[i]);
      const dx = wx * ca - wz * sa, dz = wx * sa + wz * ca;
      h += amp * WAVE.A[i] * Math.sin(k * (dx * x + dz * z) - om * t + WAVE.PH[i]);
    }
    return h;
  }

  update(dt, camera, sky, shipInfo) {
    const c = this.cur, tg = this.target;
    this.time += dt;
    c.amp = damp(c.amp, tg.amp, 1.0, dt); c.storm = damp(c.storm, tg.storm, 0.8, dt); c.rain = damp(c.rain, tg.rain, 1.2, dt); c.wake = damp(c.wake, tg.wake, 2.5, dt);
    c.chop = damp(c.chop, tg.chop, 1.2, dt); c.spec = damp(c.spec, tg.spec, 1.5, dt);
    const u = this.uniforms;
    u.uTime.value = this.time; u.uAmp.value = c.amp; u.uChop.value = c.chop; u.uStorm.value = c.storm; u.uRain.value = c.rain; u.uWake.value = c.wake;
    u.uCamPos.value.copy(camera.position);
    if (camera.position.x !== 0 || camera.position.z !== 0) u.uCenter.value.set(camera.position.x, camera.position.z);
    // wind direction (from sky wind if provided)
    if (sky) {
      u.uSunDir.value.copy(sky.lightDir);
      const si = clamp(sky.sunIntensity / 3.2, 0.06, 1.25);
      u.uSunColor.value.copy(sky.sunColor).multiplyScalar(si);
      u.uFogColor.value.copy(sky.fogColor);
      u.uAmbient.value.copy(sky.ambientColor);
      u.uFlash.value = sky.cur.flash;
      u.uSpec.value = c.spec * (1 - sky.cur.storm * 0.55) * (1 - sky.cur.cloud * 0.25);
      const baseDen = this.mode === 'harbor' ? 0.00008 : 0.000045;
      this.fogDensity = damp(this.fogDensity, baseDen + sky.cur.storm * 0.00095 + sky.cur.rain * 0.00032 + sky.cur.haze * 0.00011, 1.2, dt);
      u.uFogDensity.value = this.fogDensity;
    }
    // water colors per mode / weather
    const deepT = new THREE.Color(), shalT = new THREE.Color();
    if (this.mode === 'harbor') { deepT.setRGB(0.008, 0.046, 0.064); shalT.setRGB(0.022, 0.165, 0.165); }
    else { deepT.setRGB(0.004, 0.026, 0.070); shalT.setRGB(0.012, 0.105, 0.16); }
    const stormCol = new THREE.Color().setRGB(0.030, 0.042, 0.052);
    deepT.lerp(stormCol, c.storm * 0.7); shalT.lerp(new THREE.Color().setRGB(0.055, 0.085, 0.09), c.storm * 0.75);
    this.colors.deep.lerp(deepT, 1 - Math.exp(-0.8 * dt)); this.colors.shallow.lerp(shalT, 1 - Math.exp(-0.8 * dt));
    u.uDeep.value.copy(this.colors.deep); u.uShallow.value.copy(this.colors.shallow);
    if (shipInfo) {
      u.uShipPos.value.set(shipInfo.x, shipInfo.z);
      u.uShipFwd.value.set(shipInfo.fx, shipInfo.fz).normalize();
    }
  }
}
