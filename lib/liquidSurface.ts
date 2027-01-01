import { liquidMaterialShader, resolveLiquidMaterial, type LiquidMaterial } from "./liquidMaterial";
import { glyphTileSize, maxTitleGlyphs, type LiquidTitleField, type LiquidTitleFrame } from "./liquidTitle";

export const maxDrops = 17;

const vertexSource = `
attribute vec2 a_position;
void main() {
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const fragmentSource = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

uniform vec2 u_resolution;
uniform vec3 u_drops[${maxDrops}];
uniform float u_time;
uniform vec4 u_neck;
uniform float u_neck_radius;
uniform vec4 u_drag_fringe;
uniform vec4 u_stretch;
uniform sampler2D u_title_field;
uniform vec4 u_title_bounds;
uniform vec4 u_glyph_from[${maxTitleGlyphs}];
uniform vec4 u_glyph_to[${maxTitleGlyphs}];
uniform vec2 u_title_morph;
uniform vec3 u_blob_material;
uniform vec3 u_morph_material;
uniform vec3 u_blob_tint;
uniform vec3 u_morph_tint;
uniform bool u_transparent;

${liquidMaterialShader}

const float iso = .142;
const float supportScale = 2.10;

vec2 stretchMetric(vec2 offset, float lengthScale) {
  vec2 parallel = u_stretch.xy * dot(offset, u_stretch.xy);
  return parallel / lengthScale + (offset - parallel) * sqrt(lengthScale);
}

vec2 taperTail(vec2 offset, float radius) {
  vec2 parallel = u_stretch.xy * dot(offset, u_stretch.xy);
  float tail = smoothstep(.05, 1.3, -dot(offset, u_stretch.xy) / radius);
  return parallel + (offset - parallel) * (1.0 + .44 * max(0.0, u_stretch.z) * tail);
}

float glyphDistance(vec2 uv, float index, float count, float progress) {
  const float inset = .5 / ${glyphTileSize}.0;
  vec2 tile = clamp(uv, vec2(inset), vec2(1.0 - inset));
  vec2 shapes = texture2D(u_title_field, vec2((index + tile.x) / count, tile.y)).rg;
  return mix(shapes.x, shapes.y, progress) - .5;
}

vec3 titleContour(vec2 point, float phase, float pixel) {
  vec3 contour = vec3(-1.0, 0.0, 0.0);
  float count = u_title_morph.y;
  for (int i = 0; i < ${maxTitleGlyphs}; i++) {
    if (float(i) >= count) break;
    float index = float(i);
    float stagger = (index / max(count - 1.0, 1.0) - .5) * .21;
    float progress = clamp(phase + sin(phase * 3.14159) * stagger, 0.0, 1.0);
    float curve = sin(progress * 3.14159);
    vec4 box = mix(u_glyph_from[i], u_glyph_to[i], progress);
    float bend = sin(index * 1.7 + .8);
    box.x -= curve * box.z * .055 * bend;
    box.y += curve * box.w * (.11 * bend - .065);
    vec2 uv = (point - box.xy) / box.zw;
    uv.x += curve * (uv.y - .5) * (.13 + .12 * bend);
    uv.y += curve * sin((uv.x - .5) * 3.14159) * .055;
    if (any(lessThan(uv, vec2(0.0))) || any(greaterThan(uv, vec2(1.0)))) continue;

    // Thicken the changing contours slightly so narrow strokes stay connected.
    float rounding = .075 * curve * curve;
    float scale = min(box.z, box.w) * .42;
    float distance = (glyphDistance(uv, index, count, progress) + rounding) * scale;
    if (distance > contour.x) {
      vec2 stepUV = vec2(pixel) / box.zw;
      vec2 neighbours = vec2(
        glyphDistance(uv + vec2(stepUV.x, 0.0), index, count, progress),
        glyphDistance(uv + vec2(0.0, stepUV.y), index, count, progress)
      );
      contour = vec3(distance, (neighbours + rounding) * scale);
    }
  }
  return contour;
}

void main() {
  vec2 point = vec2(gl_FragCoord.x, u_resolution.y - gl_FragCoord.y) / u_resolution.y;
  float pixel = 1.0 / u_resolution.y;
  float time = u_time;
  vec2 wave = vec2(
    sin(point.y * 8.0 + point.x * 4.0 + time * .68),
    cos(point.x * 8.0 - point.y * 5.0 - time * .57)
  );
  vec2 warped = point + wave * .017;
  vec2 kernels[${maxDrops + 1}];
  vec2 neckDelta = vec2(0.0);
  vec2 footprintGradient = vec2(0.0);
  float footprint = 0.0;
  float ceilingSquared = 0.0;
  vec2 titleVolume = vec2(0.0);
  vec2 titleGradient = vec2(0.0);
  float titleInk = 0.0;
  float titleEdge = 0.0;
  float titleFlow = sin(u_title_morph.x * 3.14159);

  // The center plane identifies pixels that can intersect the 3D surface.
  for (int i = 0; i < ${maxDrops}; i++) {
    vec3 drop = u_drops[i];
    vec2 delta = warped - drop.xy;
    bool dragging = float(i) == u_stretch.w;
    float lengthScale = dragging ? 1.0 + u_stretch.z : 1.0;
    delta += u_stretch.xy * drop.z * (lengthScale - 1.0) * .28;
    if (dragging) delta = taperTail(delta, max(.001, drop.z));
    vec2 stretched = stretchMetric(delta, lengthScale);
    float supportSquared = drop.z * drop.z * supportScale;
    float distanceSquared = dot(stretched, stretched);
    float inverseSupport = 1.0 / max(supportSquared, .000001);
    float kernel = max(0.0, (supportSquared - distanceSquared) * inverseSupport);
    kernels[i] = vec2(kernel, inverseSupport * lengthScale);
    footprint += kernel * kernel * kernel;
    footprintGradient += stretchMetric(stretched, lengthScale) * kernel * kernel * (6.0 * inverseSupport);
    ceilingSquared = max(ceilingSquared, (supportSquared - distanceSquared) / lengthScale);
  }

  // Treat the stretching neck as a tapered volume in the same field.
  kernels[${maxDrops}] = vec2(0.0);
  if (u_neck_radius > 0.0) {
    vec2 axis = u_neck.zw - u_neck.xy;
    float t = clamp(dot(warped - u_neck.xy, axis) / max(dot(axis, axis), .0001), 0.0, 1.0);
    neckDelta = warped - mix(u_neck.xy, u_neck.zw, t);
    float radius = u_neck_radius * (.55 + .45 * abs(t * 2.0 - 1.0));
    float supportSquared = radius * radius * supportScale;
    float distanceSquared = dot(neckDelta, neckDelta);
    float inverseSupport = 1.0 / max(supportSquared, .000001);
    float kernel = max(0.0, (supportSquared - distanceSquared) * inverseSupport);
    kernels[${maxDrops}] = vec2(kernel, inverseSupport);
    footprint += kernel * kernel * kernel;
    footprintGradient += neckDelta * kernel * kernel * (6.0 * inverseSupport);
    ceilingSquared = max(ceilingSquared, supportSquared - distanceSquared);
  }

  // The glyph contours feed the same volume and lighting as the drops.
  if (u_title_morph.x > 0.0 && u_title_morph.x < 1.0) {
    vec2 samplePoint = point + (warped - point) * titleFlow * .24;
    vec2 uv = (samplePoint - u_title_bounds.xy) / u_title_bounds.zw;
    if (all(greaterThan(uv, vec2(0.0))) && all(lessThan(uv, vec2(1.0)))) {
      float phase = u_title_morph.x;
      vec3 contour = titleContour(samplePoint, phase, pixel);
      float distance = contour.x;
      float thickness = max(.009, min(.039, u_title_bounds.w * .14));
      float slope = .67 / thickness;
      float scaled = distance * slope;
      float rounding = exp(-max(0.0, scaled) / .47834);
      float kernel = scaled < 0.0 ? max(0.0, .52166 + scaled) : 1.0 - .47834 * rounding;
      titleInk = smoothstep(-pixel, pixel, distance);
      titleEdge = smoothstep(-pixel * 3.0, 0.0, distance);
      titleVolume = vec2(kernel, 1.0 / (thickness * thickness));
      if (kernel > 0.0 && kernel < 1.0) {
        titleGradient = (distance - contour.yz) * (slope * rounding / pixel);
      }
      footprint += kernel * kernel * kernel;
      footprintGradient += titleGradient * (3.0 * kernel * kernel);
      ceilingSquared = max(ceilingSquared, kernel / titleVolume.y);
    }
  }

  float grainValue = grain(gl_FragCoord.xy) - .5;
  vec2 screen = gl_FragCoord.xy / u_resolution;
  float ambient = backdrop(screen);
  vec3 background = vec3(ambient + grainValue * .017 * u_blob_material.y);
  vec3 material = mix(u_blob_material, u_morph_material, titleInk);
  float feather = max(length(footprintGradient) * pixel * 1.15, .002);
  // Offset the RGB edges in screen space while keeping the interior shading neutral.
  float dragZone = 1.0 - smoothstep(u_drag_fringe.z * .63, u_drag_fringe.z * 1.85 + .001,
    distance(point, u_drag_fringe.xy));
  float fringePixels = 2.05 + 5.3 * dragZone * u_drag_fringe.w;
  float fringe = material.z * (1.0 - titleEdge * .87) * fringePixels * pixel
    * dot(footprintGradient, vec2(.88, .47));
  vec3 coverage = smoothstep(vec3(iso - feather), vec3(iso + feather),
    vec3(footprint) + fringe * vec3(-1.0, .30, 1.0));
  vec3 color = background;
  float alpha = 1.0;
  float visibleCoverage = max(coverage.r, max(coverage.g, coverage.b));
  if (u_transparent) alpha = visibleCoverage;

  if (visibleCoverage > 0.0) {
    // Solve for the front intersection of an orthographic ray with the field.
    // Along this ray the field decreases monotonically with squared depth.
    float low = 0.0;
    float high = ceilingSquared;
    for (int pass = 0; pass < 7; pass++) {
      float depthSquared = .5 * (low + high);
      float density = 0.0;
      for (int i = 0; i < ${maxDrops + 1}; i++) {
        float kernel = max(0.0, kernels[i].x - depthSquared * kernels[i].y);
        density += kernel * kernel * kernel;
      }
      float titleKernel = max(0.0, titleVolume.x - depthSquared * titleVolume.y);
      density += titleKernel * titleKernel * titleKernel;
      if (density > iso) low = depthSquared;
      else high = depthSquared;
    }
    float depthSquared = footprint >= iso ? .5 * (low + high) : 0.0;
    float depth = sqrt(depthSquared);
    vec3 gradient = vec3(0.0);
    for (int i = 0; i < ${maxDrops}; i++) {
      float kernel = max(0.0, kernels[i].x - depthSquared * kernels[i].y);
      bool dragging = float(i) == u_stretch.w;
      float lengthScale = dragging ? 1.0 + u_stretch.z : 1.0;
      vec2 delta = warped - u_drops[i].xy + u_stretch.xy * u_drops[i].z * (lengthScale - 1.0) * .28;
      if (dragging) delta = taperTail(delta, max(.001, u_drops[i].z));
      vec2 planarGradient = stretchMetric(stretchMetric(delta, lengthScale), lengthScale) / lengthScale;
      gradient += vec3(planarGradient, depth) * (6.0 * kernel * kernel * kernels[i].y);
    }

    vec2 neck = kernels[${maxDrops}];
    float neckKernel = max(0.0, neck.x - depthSquared * neck.y);
    gradient += vec3(neckDelta, depth) * (6.0 * neckKernel * neckKernel * neck.y);
    float titleKernel = max(0.0, titleVolume.x - depthSquared * titleVolume.y);
    gradient += vec3(titleGradient * .5, depth * titleVolume.y) * (6.0 * titleKernel * titleKernel);

    // Apply the derivatives of the wave to the surface normal.
    float waveX = cos(point.y * 8.0 + point.x * 4.0 + time * .68) * .017;
    float waveY = -sin(point.x * 8.0 - point.y * 5.0 - time * .57) * .017;
    vec2 warpedGradient = vec2(
      gradient.x * (1.0 + waveX * 4.0) + gradient.y * waveY * 8.0,
      gradient.x * waveX * 8.0 + gradient.y * (1.0 - waveY * 5.0)
    );
    vec3 normal = normalize(vec3(warpedGradient, gradient.z + .00001));
    float glass = shadeLiquid(normal, screen, wave, depth, grainValue,
      material.x * (1.0 - titleInk * .27), material.y * (1.0 - titleInk * .50));

    // Keep the text legible while letting the refracted backdrop show through.
    float titleShade = 1.0 - smoothstep(.21, .58, length((screen - .5) * vec2(1.10, 1.58)));
    float tone = mix(glass, ambient, titleShade * .72 * (1.0 - titleInk));
    float lettering = mix(.88, .29 + glass * .85, smoothstep(0.0, .60, titleFlow));
    vec3 tint = mix(u_blob_tint, u_morph_tint, titleInk);
    vec3 shaded = mix(vec3(tone), vec3(lettering), titleInk) * tint;
    color = mix(background, shaded, u_transparent ? coverage / visibleCoverage : coverage);
  }

  gl_FragColor = vec4(color, alpha);
}
`;

export function createLiquidSurface(canvas: HTMLCanvasElement, transparent = false) {
  const context = canvas.getContext("webgl", { alpha: transparent, premultipliedAlpha: false, antialias: false, depth: false, powerPreference: "low-power" });
  if (!context) return;
  const gl = context;

  function compile(type: number, source: string) {
    const shader = gl.createShader(type);
    if (!shader) return;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
    gl.deleteShader(shader);
  }

  const vertex = compile(gl.VERTEX_SHADER, vertexSource);
  const fragment = compile(gl.FRAGMENT_SHADER, fragmentSource);
  const program = gl.createProgram();
  const buffer = gl.createBuffer();
  if (!vertex || !fragment || !program || !buffer) {
    if (vertex) gl.deleteShader(vertex);
    if (fragment) gl.deleteShader(fragment);
    if (program) gl.deleteProgram(program);
    if (buffer) gl.deleteBuffer(buffer);
    return;
  }

  gl.attachShader(program, vertex);
  gl.attachShader(program, fragment);
  gl.linkProgram(program);
  gl.deleteShader(vertex);
  gl.deleteShader(fragment);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    gl.deleteBuffer(buffer);
    return;
  }

  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "a_position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
  const resolution = gl.getUniformLocation(program, "u_resolution");
  const drops = gl.getUniformLocation(program, "u_drops[0]");
  const time = gl.getUniformLocation(program, "u_time");
  const neck = gl.getUniformLocation(program, "u_neck");
  const neckRadius = gl.getUniformLocation(program, "u_neck_radius");
  const dragFringe = gl.getUniformLocation(program, "u_drag_fringe");
  const stretch = gl.getUniformLocation(program, "u_stretch");
  const titleBounds = gl.getUniformLocation(program, "u_title_bounds");
  const titleMorph = gl.getUniformLocation(program, "u_title_morph");
  const glyphFrom = gl.getUniformLocation(program, "u_glyph_from[0]");
  const glyphTo = gl.getUniformLocation(program, "u_glyph_to[0]");
  const titleTexture = gl.createTexture();
  if (!titleTexture) {
    gl.deleteBuffer(buffer);
    gl.deleteProgram(program);
    return;
  }
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, titleTexture);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
  gl.uniform1i(gl.getUniformLocation(program, "u_title_field"), 0);
  gl.uniform1i(gl.getUniformLocation(program, "u_transparent"), Number(transparent));
  const blobMaterial = gl.getUniformLocation(program, "u_blob_material");
  const morphMaterial = gl.getUniformLocation(program, "u_morph_material");
  const blobTint = gl.getUniformLocation(program, "u_blob_tint");
  const morphTint = gl.getUniformLocation(program, "u_morph_tint");
  let currentMaterial: LiquidMaterial | undefined;
  let currentMorphMaterial: LiquidMaterial | undefined;

  function updateMaterials(material?: LiquidMaterial, override?: LiquidMaterial) {
    const blob = resolveLiquidMaterial(material);
    const morph = resolveLiquidMaterial(override, blob);
    gl.uniform3f(blobMaterial, blob.shine, blob.grain, blob.aberration);
    gl.uniform3f(morphMaterial, morph.shine, morph.grain, morph.aberration);
    gl.uniform3f(blobTint, ...blob.tint);
    gl.uniform3f(morphTint, ...morph.tint);
    currentMaterial = material;
    currentMorphMaterial = override;
  }

  updateMaterials();
  let uploadedTitle: LiquidTitleField | undefined;

  return {
    resize(width: number, height: number) {
      canvas.width = width;
      canvas.height = height;
      gl.viewport(0, 0, width, height);
      gl.uniform2f(resolution, width, height);
    },
    draw(points: Float32Array, elapsed: number, bridge: Float32Array, radius: number, fringe: Float32Array, pull: Float32Array, title?: LiquidTitleFrame, material?: LiquidMaterial) {
      if (currentMaterial !== material || currentMorphMaterial !== title?.material) updateMaterials(material, title?.material);
      gl.uniform3fv(drops, points);
      gl.uniform1f(time, elapsed);
      gl.uniform4fv(neck, bridge);
      gl.uniform1f(neckRadius, radius);
      gl.uniform4fv(dragFringe, fringe);
      gl.uniform4fv(stretch, pull);
      const field = title?.field;
      if (field && field !== uploadedTitle) {
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, field.width, field.height, 0, gl.RGBA, gl.UNSIGNED_BYTE, field.pixels);
        gl.uniform4fv(titleBounds, field.bounds);
        gl.uniform4fv(glyphFrom, field.from);
        gl.uniform4fv(glyphTo, field.to);
        uploadedTitle = field;
      }
      gl.uniform2f(titleMorph, field ? title.progress : 0, field?.count ?? 0);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    dispose() {
      gl.deleteTexture(titleTexture);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
