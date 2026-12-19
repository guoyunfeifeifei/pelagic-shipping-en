// Physically-inspired procedural sky: atmosphere gradient, sun, moon, stars, fbm clouds, lightning and cube-map environment capture.
import * as THREE from 'three';
import { clamp, lerp, smoothstep, damp, DEG, TAU } from '../core/utils.js';

const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = normalize(position);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_Position.z = gl_Position.w;
}
`;

const SKY_FRAG = /* glsl */`
precision highp float;
uniform vec3 uSunDir;
uniform vec3 uMoonDir;
uniform float uTime;
uniform float uCloud;
uniform float uStorm;
uniform float uFlash;
uniform float uHaze;
uniform float uSunStrength;
varying vec3 vDir;

float hash21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float hash31(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.yzx + 33.33); return fract((p.x + p.y) * p.z); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  float a = hash21(i), b = hash21(i + vec2(1.0, 0.0)), c = hash21(i + vec2(0.0, 1.0)), d = hash21(i + vec2(1.0, 1.0));
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}
float fbm(vec2 p) {
  float s = 0.0, a = 0.5;
  mat2 rot = mat2(0.8, -0.6, 0.6, 0.8);
  for (int i = 0; i < 5; i++) { s += a * vnoise(p); p = rot * p * 2.03 + 11.7; a *= 0.5; }
  return s / 0.96875;
}

void main() {
  vec3 dir = normalize(vDir);
  vec3 sun = normalize(uSunDir);
  vec3 moon = normalize(uMoonDir);
  float h = dir.y;
  float sunEl = sun.y;
  float day = smoothstep(-0.12, 0.16, sunEl);
  float dusk = exp(-pow((sunEl - 0.01) / 0.135, 2.0));
  float night = 1.0 - smoothstep(-0.17, 0.02, sunEl);

  vec2 sunH = normalize(vec2(sun.x, sun.z) + vec2(1e-4, 0.0));
  vec2 dirH = normalize(vec2(dir.x, dir.z) + vec2(1e-4, 0.0));
  float az = clamp(dot(sunH, dirH), -1.0, 1.0);
  float sunSide = pow(max(az, 0.0), 1.85);
  float antiSide = pow(max(-az, 0.0), 2.0);

  // --- base gradient
  vec3 zenDay = vec3(0.020, 0.115, 0.40);
  vec3 zenDusk = vec3(0.014, 0.040, 0.175);
  vec3 zenNight = vec3(0.0022, 0.0045, 0.016);
  vec3 zen = mix(zenNight, mix(zenDusk, zenDay, smoothstep(0.10, 0.46, sunEl)), smoothstep(-0.14, 0.07, sunEl));

  vec3 horDay = mix(vec3(0.30, 0.52, 0.86), vec3(0.58, 0.72, 0.88), uHaze * 0.65);
  vec3 horDuskCool = vec3(0.14, 0.21, 0.52);
  vec3 horDuskWarm = vec3(2.35, 0.58, 0.085);
  vec3 horDusk = mix(horDuskCool, horDuskWarm, 0.06 + 0.94 * sunSide);
  horDusk = mix(horDusk, vec3(0.58, 0.24, 0.38), antiSide * 0.40 * (1.0 - sunSide));
  vec3 horNight = vec3(0.008, 0.015, 0.042);
  vec3 hor = mix(horNight, mix(horDusk, horDay, smoothstep(0.14, 0.48, sunEl)), smoothstep(-0.16, 0.05, sunEl));

  float glowBand = exp(-max(h, 0.0) * mix(7.0, 4.0, uHaze)) * (0.04 + 0.96 * pow(max(az, 0.0), 2.2));
  hor += vec3(1.7, 0.56, 0.14) * glowBand * dusk * 0.85;
  hor += vec3(1.0, 0.34, 0.42) * exp(-max(h, 0.0) * 7.0) * antiSide * dusk * 0.28;

  float t = max(h, 0.0);
  vec3 col = mix(hor, zen, pow(t, mix(0.46, 0.34, uHaze)));
  col = mix(col, hor, exp(-t * 18.0) * (0.18 + 0.4 * uHaze));

  // --- sun glow + disc
  float sd = max(dot(dir, sun), 0.0);
  vec3 sunCol = mix(vec3(1.0, 0.34, 0.10), vec3(1.0, 0.93, 0.80), smoothstep(0.02, 0.34, sunEl));
  float clearSky = (1.0 - uCloud * 0.5) * (1.0 - uStorm * 0.8);
  col += sunCol * (pow(sd, 5.0) * 0.09 + pow(sd, 46.0) * 0.34 + pow(sd, 520.0) * 2.0) * (0.25 + 0.75 * day) * (1.0 + uHaze * 0.45) * clearSky * uSunStrength;
  float disc = smoothstep(0.99966, 0.99989, sd);
  col += sunCol * disc * 26.0 * smoothstep(-0.05, 0.01, sunEl) * (1.0 - uStorm * 0.9) * (1.0 - min(uCloud * 0.9, 0.92)) * uSunStrength;

  // --- stars
  if (h > 0.0) {
    float starMask = night * (1.0 - uCloud) * (1.0 - uStorm) * smoothstep(0.0, 0.2, h);
    if (starMask > 0.004) {
      vec3 sp = dir * 360.0; vec3 cell = floor(sp);
      float rnd = hash31(cell);
      float star = step(0.9965, rnd) * smoothstep(0.62, 0.05, length(fract(sp) - 0.5));
      star *= 0.65 + 0.35 * sin(uTime * (1.2 + rnd * 5.0) + rnd * 40.0);
      vec3 sp2 = dir * 150.0; vec3 c2 = floor(sp2); float r2 = hash31(c2 + 17.0);
      float star2 = step(0.9945, r2) * smoothstep(0.55, 0.04, length(fract(sp2) - 0.5)) * 2.2;
      vec3 tint = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.86, 0.7), fract(rnd * 17.0));
      col += tint * (star * 1.1 + star2) * starMask;
    }
  }

  // --- moon
  float md = max(dot(dir, moon), 0.0);
  float mV = night * smoothstep(-0.04, 0.1, moon.y) * (1.0 - uStorm * 0.9);
  float moonDisc = smoothstep(0.99950, 0.99978, md);
  col += vec3(0.86, 0.90, 1.0) * moonDisc * 2.8 * mV * (1.0 - min(uCloud, 0.95) * 0.85);
  col += vec3(0.30, 0.40, 0.68) * (pow(md, 24.0) * 0.32 + pow(md, 140.0) * 0.6) * mV * (1.0 - uCloud * 0.6);

  // --- clouds (projected on an infinite layer)
  if (h > 0.003) {
    vec2 cp = dir.xz / (h + 0.05);
    vec2 wind = vec2(0.85, 0.32) * uTime;
    vec2 p = cp * 0.5 + wind * 0.012;
    vec2 q = vec2(fbm(p * 0.45 + 3.1), fbm(p * 0.45 + 8.4));
    float n = fbm(p + q * 1.45);
    float n2 = fbm(p * 2.6 + q * 1.8 + 11.0);
    float shape = clamp(((n * 0.78 + n2 * 0.22) - 0.33) * 2.45, 0.0, 1.0);
    float cover = clamp(uCloud + uStorm * 0.62, 0.0, 1.0);
    float dens = smoothstep(1.0 - cover - 0.03, 1.0 - cover + 0.27, shape);
    float horizonFade = smoothstep(0.003, 0.075, h);
    float sunUp = smoothstep(-0.10, 0.3, sunEl);
    vec3 litCol = mix(vec3(2.25, 0.84, 0.40), vec3(1.22, 1.18, 1.10), sunUp * 0.78 + 0.06);
    vec3 ambCol = mix(vec3(0.055, 0.07, 0.16), vec3(0.38, 0.46, 0.62), sunUp);
    float topLight = smoothstep(0.25, 0.78, shape * 0.72 + (1.0 - dens) * 0.34);
    float rim = pow(sd, 8.0) * (1.0 - dens) * 1.15 + pow(sd, 2.0) * 0.10;
    vec3 ccol = mix(ambCol, litCol, topLight) * (0.52 + 0.48 * dens);
    ccol += litCol * rim * (0.35 + 1.05 * dusk) * uSunStrength;
    // warm under-lighting near the sun during golden hour
    ccol += vec3(1.4, 0.58, 0.24) * dusk * dens * (1.0 - topLight) * (0.25 + 0.75 * sunSide) * 0.85;
    ccol = mix(ccol, vec3(0.030, 0.036, 0.052) * (0.55 + 0.8 * topLight), uStorm * 0.9);
    ccol = mix(ccol, ccol * vec3(1.22, 0.78, 0.62), dusk * 0.45 * (0.4 + 0.6 * sunSide));
    ccol += vec3(0.72, 0.80, 1.0) * uFlash * (0.35 + dens * 1.3) * 2.2;
    float alpha = clamp(dens * horizonFade * (0.90 + 0.10 * uStorm), 0.0, 1.0);
    col = mix(col, ccol, alpha);
  }

  col += vec3(0.32, 0.38, 0.55) * uFlash * 0.16 * smoothstep(0.0, 0.5, h);
  col += vec3(1.0, 0.8, 0.6) * uFlash * 0.05 * (1.0 - smoothstep(0.0, 0.4, h));

  // below horizon
  col = mix(col, mix(hor, vec3(0.006, 0.012, 0.026), 0.35), 1.0 - smoothstep(-0.10, 0.0, h));

  float dither = (hash21(gl_FragCoord.xy + fract(uTime) * 31.0) - 0.5) / 255.0;
  gl_FragColor = vec4(max(col + dither, 0.0), 1.0);
}
`;

export class SkySystem {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.uniforms = {
      uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uMoonDir: { value: new THREE.Vector3(0, 0.5, 1) },
      uTime: { value: 0 }, uCloud: { value: 0.2 }, uStorm: { value: 0 }, uFlash: { value: 0 }, uHaze: { value: 0.2 }, uSunStrength: { value: 1 },
    };
    this.material = new THREE.ShaderMaterial({ uniforms: this.uniforms, vertexShader: SKY_VERT, fragmentShader: SKY_FRAG, side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 24), this.material);
    this.dome.scale.setScalar(9000); this.dome.frustumCulled = false; this.dome.renderOrder = -100;
    scene.add(this.dome);

    this.envScene = new THREE.Scene();
    const envDome = new THREE.Mesh(new THREE.SphereGeometry(1, 32, 16), this.material); envDome.scale.setScalar(80); envDome.frustumCulled = false; this.envScene.add(envDome);

    this.cubeRT = new THREE.WebGLCubeRenderTarget(256, { type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
    this.cubeRT.texture.generateMipmaps = true;
    this.cubeCam = new THREE.CubeCamera(0.1, 500, this.cubeRT);
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.envRT = null; this.onEnv = null;

    this.keyLight = new THREE.DirectionalLight(0xffffff, 3.0);
    this.keyLight.castShadow = true;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    const sc = this.keyLight.shadow.camera; sc.left = -170; sc.right = 170; sc.top = 170; sc.bottom = -170; sc.near = 20; sc.far = 900;
    this.keyLight.shadow.bias = -0.00035; this.keyLight.shadow.normalBias = 0.55;
    scene.add(this.keyLight, this.keyLight.target);
    this.hemi = new THREE.HemisphereLight(0xbcd6ff, 0x3a4654, 0.55);
    scene.add(this.hemi);
    this.fill = new THREE.DirectionalLight(0x88aaff, 0.0);
    scene.add(this.fill, this.fill.target);

    this.hours = 12; this.maxElev = 60; this.sunrise = 6; this.sunset = 18; this.southern = false; this.moonAz = 208; this.moonEl = 40;
    this.sunDir = new THREE.Vector3(0, 1, 0); this.moonDir = new THREE.Vector3(0, 0.6, 1);
    this.cur = { cloud: 0.2, storm: 0, rain: 0, haze: 0.2, flash: 0 };
    this.target = { cloud: 0.2, storm: 0, rain: 0, haze: 0.2, flash: 0 };
    this.time = 0; this.sunEl = 1; this.dayFactor = 1; this.nightFactor = 0; this.twilight = 0;
    this.lightDir = new THREE.Vector3(0, 1, 0); this.sunColor = new THREE.Color(1, 1, 1); this.sunIntensity = 3;
    this.fogColor = new THREE.Color(0.5, 0.6, 0.75); this.ambientColor = new THREE.Color(0.5, 0.6, 0.75);
    this.envDirty = true; this.lastEnv = -99; this.envInterval = 0.2; this._lastEnvKey = ''; this.exposure = 1;
    this.lightning = { next: 6, t: 0, seq: 0 };
  }

  setTimeOfDay(hours, opts = {}) {
    if (opts.maxElev !== undefined) this.maxElev = opts.maxElev;
    if (opts.sunrise !== undefined) this.sunrise = opts.sunrise;
    if (opts.sunset !== undefined) this.sunset = opts.sunset;
    if (opts.southern !== undefined) this.southern = opts.southern;
    if (opts.moonAz !== undefined) this.moonAz = opts.moonAz;
    if (opts.moonEl !== undefined) this.moonEl = opts.moonEl;
    this.hours = ((hours % 24) + 24) % 24;
    const span = this.sunset - this.sunrise;
    const ang = Math.PI * (this.hours - this.sunrise) / span;
    const el = this.maxElev * Math.sin(ang) * DEG;
    const az = this.southern ? 90 - 180 * (this.hours - this.sunrise) / span : 90 + 180 * (this.hours - this.sunrise) / span;
    const azR = az * DEG;
    this.sunDir.set(Math.cos(el) * Math.sin(azR), Math.sin(el), -Math.cos(el) * Math.cos(azR)).normalize();
    const maz = this.moonAz * DEG, mel = this.moonEl * DEG;
    this.moonDir.set(Math.cos(mel) * Math.sin(maz), Math.sin(mel), -Math.cos(mel) * Math.cos(maz)).normalize();
    this.sunEl = Math.sin(el);
    this.envDirty = true;
  }

  setWeather(w) { for (const k of ['cloud', 'storm', 'rain', 'haze']) if (w[k] !== undefined) this.target[k] = clamp(w[k], 0, 1); }
  flash(strength = 1) { this.cur.flash = Math.max(this.cur.flash, strength); }
  setShadowSize(n) { this.keyLight.shadow.mapSize.set(n, n); if (this.keyLight.shadow.map) { this.keyLight.shadow.map.dispose(); this.keyLight.shadow.map = null; } }

  update(dt, camera, focus) {
    const c = this.cur;
    c.cloud = damp(c.cloud, this.target.cloud, 0.9, dt); c.storm = damp(c.storm, this.target.storm, 0.7, dt);
    c.rain = damp(c.rain, this.target.rain, 1.2, dt); c.haze = damp(c.haze, this.target.haze, 0.8, dt);
    c.flash = Math.max(0, c.flash - dt * 4.2);
    this.time += dt * (0.6 + c.cloud * 0.8);
    const sunEl = this.sunEl;
    const day = smoothstep(-0.12, 0.18, sunEl);
    const night = 1 - smoothstep(-0.17, 0.02, sunEl);
    this.dayFactor = day; this.nightFactor = clamp(1 - smoothstep(0.05, 0.34, sunEl), 0, 1);
    this.twilight = Math.exp(-Math.pow((sunEl - 0.03) / 0.16, 2));

    this.dome.position.copy(camera.position);
    const u = this.uniforms;
    u.uSunDir.value.copy(this.sunDir); u.uMoonDir.value.copy(this.moonDir);
    u.uTime.value = this.time; u.uCloud.value = c.cloud; u.uStorm.value = c.storm; u.uFlash.value = c.flash; u.uHaze.value = c.haze;
    u.uSunStrength.value = 1.0 - c.haze * 0.3;

    // ---- lights
    const sunUp = smoothstep(-0.06, 0.16, sunEl);
    const moonUp = 1 - smoothstep(-0.19, -0.05, sunEl);
    const stormDim = 1 - c.storm * 0.72 - c.cloud * 0.24;
    const moonW = moonUp * (1 - sunUp);
    const warm = 1 - smoothstep(0.0, 0.42, sunEl);
    if (sunUp >= 0.02) {
      this.lightDir.copy(this.sunDir);
      const warmCol = new THREE.Color(1.0, 0.42, 0.14).lerp(new THREE.Color(1.0, 0.93, 0.84), 1 - warm);
      this.sunColor.copy(warmCol);
      this.sunIntensity = 6.0 * sunUp * Math.max(0.1, stormDim);
    } else {
      this.lightDir.copy(this.moonDir);
      this.sunColor.setRGB(0.52, 0.66, 1.0);
      this.sunIntensity = 0.70 * moonW * Math.max(0.3, 1 - c.storm * 0.6) + 0.08;
    }
    this.sunIntensity += c.flash * 2.6;
    this.keyLight.color.copy(this.sunColor); this.keyLight.intensity = this.sunIntensity;
    const f = focus || new THREE.Vector3();
    this.keyLight.position.copy(f).addScaledVector(this.lightDir, 380);
    this.keyLight.target.position.copy(f); this.keyLight.target.updateMatrixWorld();
    this.keyLight.castShadow = this.sunIntensity > 0.22;
    // cool sky fill from the opposite side
    const fx = -this.lightDir.x * 180 + f.x + 60, fz = -this.lightDir.z * 180 + f.z - 40;
    this.fill.position.set(fx, f.y + 190, fz); this.fill.target.position.copy(f); this.fill.target.updateMatrixWorld();
    this.fill.color.setRGB(0.52, 0.66, 1.0).lerp(new THREE.Color(1.0, 0.52, 0.30), this.twilight * 0.75);
    this.fill.intensity = (1.0 * day + 0.3 * moonW + 0.1) * (1 - c.cloud * 0.35) * (1 - c.storm * 0.4);

    // hemisphere ambient
    const hemiI = lerp(0.24, lerp(0.56, 0.56, day), smoothstep(-0.1, 0.15, sunEl)) * (1 - c.storm * 0.4) + c.flash * 0.7;
    this.hemi.intensity = hemiI;
    const skyD = new THREE.Color(0.56, 0.72, 1.0), skyDusk = new THREE.Color(1.0, 0.56, 0.36), skyN = new THREE.Color(0.10, 0.16, 0.34), skyS = new THREE.Color(0.34, 0.40, 0.5);
    this.hemi.color.copy(skyN).lerp(skyDusk, this.twilight * 0.92).lerp(skyD, day).lerp(skyS, c.storm * 0.6);
    this.hemi.groundColor.setRGB(0.14, 0.14, 0.17).lerp(new THREE.Color(0.44, 0.35, 0.27), Math.max(day * 0.8, this.twilight * 0.75));
    this.ambientColor.copy(this.hemi.color).multiplyScalar(hemiI * 0.8 + 0.14);

    // fog colour
    const twi = this.twilight;
    const horizon = new THREE.Color().setRGB(0.34, 0.48, 0.74).lerp(new THREE.Color(0.95, 0.50, 0.30), twi * 0.85).lerp(new THREE.Color(0.06, 0.10, 0.22), night);
    horizon.lerp(new THREE.Color(0.44, 0.49, 0.56), Math.max(c.storm * 0.75, c.haze * 0.4));
    this.fogColor.copy(horizon);
    this.exposure = lerp(1.16, 0.98, day) + twi * 0.03 - c.storm * 0.03 + c.flash * 0.1;
    this.renderer.toneMappingExposure = this.exposure;
    this.scene.environmentIntensity = lerp(0.45, 0.92, day) * (1 - c.storm * 0.3) * (1 - c.cloud * 0.12);

    // lightning during storm
    if (c.storm > 0.55 && c.rain > 0.3) {
      this.lightning.t -= dt; this.lightning.seq -= dt;
      if (this.lightning.t <= 0) { this.flash(0.75 + Math.random() * 0.45); this.lightning.seq = 0.22; this.lightning.t = 2.5 + Math.random() * 6.5; }
      else if (this.lightning.seq > 0 && this.lightning.seq < 0.09) { this.flash(0.45); this.lightning.seq = -1; }
    }

    const envKey = Math.round(this.hours * 12) + '|' + Math.round(c.cloud * 20) + '|' + Math.round(c.storm * 20) + '|' + Math.round(c.haze * 20);
    if (this.envDirty || (envKey !== this._lastEnvKey && this.time - this.lastEnv > this.envInterval)) {
      if (this.time - this.lastEnv > 0.06 || this.envDirty) this.refreshEnv();
    }
  }

  refreshEnv() {
    this.envDirty = false; this.lastEnv = this.time;
    this._lastEnvKey = Math.round(this.hours * 12) + '|' + Math.round(this.cur.cloud * 20) + '|' + Math.round(this.cur.storm * 20) + '|' + Math.round(this.cur.haze * 20);
    const prevTarget = this.renderer.getRenderTarget();
    this.cubeCam.update(this.renderer, this.envScene);
    this.renderer.setRenderTarget(prevTarget);
    if (this.envRT) this.envRT.dispose();
    this.envRT = this.pmrem.fromCubemap(this.cubeRT.texture);
    this.scene.environment = this.envRT.texture;
    if (this.onEnv) this.onEnv(this.cubeRT.texture, this.envRT.texture);
  }
}