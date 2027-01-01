/** Colour channels range from 0 to 1. Shine, grain and aberration are intensity multipliers. */
export type LiquidMaterial = {
  tint?: readonly [red: number, green: number, blue: number];
  shine?: number;
  grain?: number;
  aberration?: number;
};

const white = [1, 1, 1] as const;

export function resolveLiquidMaterial(material?: LiquidMaterial, base?: LiquidMaterial) {
  return {
    tint: material?.tint ?? base?.tint ?? white,
    shine: material?.shine ?? base?.shine ?? 1,
    grain: material?.grain ?? base?.grain ?? 1,
    aberration: material?.aberration ?? base?.aberration ?? 1,
  };
}

export const liquidMaterialShader = `
float grain(vec2 point) {
  vec3 seed = fract(vec3(point.xyx) * vec3(.1031, .1030, .0973));
  seed += dot(seed, seed.yzx + 33.33);
  return fract((seed.x + seed.y) * seed.z);
}

float backdrop(vec2 point) {
  vec2 upperWash = (point - vec2(.10, .88)) * vec2(2.9, 3.2);
  vec2 lowerWash = (point - vec2(.91, .15)) * vec2(3.3, 3.1);
  float falloff = 1.0 - smoothstep(.08, .80, length((point - .5) * vec2(1.18, 1.0)));
  float diagonal = (point.x * .57 + point.y * .81 - .68) / .095;
  return .030 + .014 * falloff + .041 * exp(-dot(upperWash, upperWash))
    + .035 * exp(-dot(lowerWash, lowerWash)) + .016 * exp(-diagonal * diagonal);
}

float shadeLiquid(vec3 normal, vec2 screen, vec2 wave, float depth, float grainValue, float shine, float grainAmount) {
  vec3 reflection = reflect(vec3(0.0, 0.0, -1.0), normal);
  vec3 refraction = refract(vec3(0.0, 0.0, -1.0), normal, 1.0 / 1.42);

  // Sample the same backdrop through the surface, spreading the transmitted light as depth rises.
  vec2 screenScale = vec2(u_resolution.y / u_resolution.x, -1.0);
  vec2 behindGlass = screen + refraction.xy * screenScale * (depth * .43 + .018);
  vec2 blur = vec2(.010 + depth * .085) * abs(screenScale);
  float transmitted = .38 * backdrop(behindGlass)
    + .155 * (backdrop(behindGlass + vec2(blur.x, 0.0))
      + backdrop(behindGlass - vec2(blur.x, 0.0))
      + backdrop(behindGlass + vec2(0.0, blur.y))
      + backdrop(behindGlass - vec2(0.0, blur.y)));

  vec3 keyDirection = normalize(vec3(-.40, -.48, .78));
  float body = max(0.0, dot(normal, keyDirection));
  vec3 lightAcross = normalize(cross(keyDirection, vec3(.6, .8, 0.0)));
  vec3 lightAlong = cross(keyDirection, lightAcross);
  vec2 reflectionUV = vec2(dot(reflection, lightAcross), dot(reflection, lightAlong)) / vec2(.30, .73);
  float roughHighlight = .17 * exp(-dot(reflectionUV, reflectionUV))
    * smoothstep(.38, .85, dot(reflection, keyDirection));
  float thickness = 1.0 - exp(-depth * 8.0);
  float scattering = (.044 + .235 * pow(body, 1.12)) * (.48 + thickness * .52);
  float sweep = dot(reflection.xy, vec2(.43, -.90)) + wave.x * .14 + wave.y * .07;
  float silverBand = (sweep - .34) / .23;
  float graphiteBand = (sweep + .18) / .27;
  float silver = .19 * exp(-silverBand * silverBand);
  float graphite = .048 * exp(-graphiteBand * graphiteBand);
  float fresnel = pow(1.0 - normal.z, 2.25);
  float rim = fresnel * (.071 + .176 * smoothstep(-.45, .95, -normal.y));
  return transmitted * (1.0 - thickness * .11) + scattering
    + (roughHighlight + silver - graphite + rim) * shine + grainValue * .024 * grainAmount;
}
`;
