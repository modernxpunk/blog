// Advect the painted striations inside a stationary water matte. Two overlapping phases
// let the current travel continuously downstream without moving the lip or the rocks.
function current(gl: WebGLRenderingContext, image: HTMLImageElement) {
  const program = gl.createProgram()!;
  const vertex = `
    attribute vec2 point;
    varying vec2 uv;
    void main() {
      uv = vec2(point.x * .5 + .5, .5 - point.y * .5);
      gl_Position = vec4(point, 0., 1.);
    }`;
  const fragment = `
    precision mediump float;
    uniform sampler2D waterfall;
    uniform float time;
    varying vec2 uv;
    vec3 sampleCurrent(vec2 flow, float phase, vec3 base) {
      vec4 sampleColor = texture2D(waterfall, uv - flow * (phase - .5));
      return mix(base, sampleColor.rgb, sampleColor.a);
    }
    void main() {
      vec4 paint = texture2D(waterfall, uv);
      float phase = fract(time + .18 * sin(uv.x * 26.) + .11 * uv.y);
      vec2 flow = vec2(-.009 + .003 * sin(uv.y * 14.), .085);
      vec3 a = sampleCurrent(flow, phase, paint.rgb);
      vec3 b = sampleCurrent(flow, fract(phase + .5), paint.rgb);
      vec3 water = mix(a, b, abs(phase * 2. - 1.));
      gl_FragColor = vec4(water * paint.a, paint.a);
    }`;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const point = gl.getAttribLocation(program, 'point');
  gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);
  gl.enableVertexAttribArray(point);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  const clock = gl.getUniformLocation(program, 'time');
  return (seconds: number) => {
    gl.uniform1f(clock, (seconds * 0.84) % 1);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };
}

export function cascadeFlow(canvas: HTMLCanvasElement, signal: AbortSignal) {
  let image: HTMLImageElement | undefined;
  let gl: WebGLRenderingContext | null = null;
  let draw: ReturnType<typeof current>;
  let failed = false;
  canvas.addEventListener(
    'webglcontextlost',
    (event) => {
      event.preventDefault();
      draw = undefined;
      failed = true;
      canvas.removeAttribute('data-flowing');
    },
    { signal },
  );
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      failed = false;
    },
    { signal },
  );
  signal.addEventListener('abort', () => gl?.getExtension('WEBGL_lose_context')?.loseContext(), {
    once: true,
  });
  return (seconds: number) => {
    if (failed) return;
    if (!image) {
      image = new Image();
      image.src = canvas.dataset.cascade!;
    }
    if (!image.complete || !image.naturalWidth) return;
    if (!draw) {
      try {
        gl = canvas.getContext('webgl', {
          alpha: true,
          depth: false,
          antialias: false,
          powerPreference: 'low-power',
        });
        draw = gl ? current(gl, image) : undefined;
      } catch {
        // Keep the painted cascade if graphics contexts or texture uploads are restricted.
      }
      if (!draw) {
        failed = true;
        return;
      }
      canvas.setAttribute('data-flowing', '');
    }
    draw(seconds);
  };
}
