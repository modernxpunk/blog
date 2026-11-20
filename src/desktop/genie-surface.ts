import { forEachGenieRow } from './genie-geometry';

// Two vertices per scanline form one continuous textured ribbon.
const bands = 96;
type Draw = (vertices: Float32Array) => void;

function textureMesh(canvas: HTMLCanvasElement, image: HTMLCanvasElement): Draw | undefined {
  const gl = canvas.getContext('webgl', { alpha: true, depth: false, antialias: true });
  if (!gl) return;
  const program = gl.createProgram()!;
  for (const [type, source] of [
    [
      gl.VERTEX_SHADER,
      'attribute vec2 point, uv; varying vec2 coord; void main(){ coord=uv; gl_Position=vec4(point,0.,1.); }',
    ],
    [
      gl.FRAGMENT_SHADER,
      'precision mediump float; varying vec2 coord; uniform sampler2D surface; void main(){ gl_FragColor=texture2D(surface,coord); }',
    ],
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
  const attribute = (name: string, data: Float32Array, usage: number) => {
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, data, usage);
    const location = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(location);
    gl.vertexAttribPointer(location, 2, gl.FLOAT, false, 0, 0);
  };
  const uv = new Float32Array((bands + 1) * 4);
  for (let row = 0; row <= bands; row++) uv.set([0, row / bands, 1, row / bands], row * 4);
  attribute('uv', uv, gl.STATIC_DRAW);
  attribute('point', new Float32Array(uv.length), gl.DYNAMIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  gl.viewport(0, 0, canvas.width, canvas.height);
  return (vertices) => {
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, vertices);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, (bands + 1) * 2);
  };
}

export function genieSurface(
  image: HTMLCanvasElement,
  shell: HTMLElement,
  from: DOMRect,
  dock: DOMRect,
) {
  const left = Math.max(0, Math.min(from.left, dock.left));
  const top = Math.max(0, Math.min(from.top, dock.top));
  const width = Math.max(1, Math.min(innerWidth, Math.max(from.right, dock.right)) - left);
  const height = Math.max(1, Math.min(innerHeight, Math.max(from.bottom, dock.bottom)) - top);
  const ratio = Math.min(devicePixelRatio, 2, 2048 / Math.max(width, height));
  const makeCanvas = () => {
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(width * ratio));
    canvas.height = Math.max(1, Math.ceil(height * ratio));
    canvas.style.cssText = `position:absolute;pointer-events:none;z-index:3;max-width:none;left:${left - from.left}px;top:${top - from.top}px;width:${width}px;height:${height}px`;
    canvas.setAttribute('aria-hidden', 'true');
    return canvas;
  };
  let canvas = makeCanvas();
  let draw: Draw | undefined;
  try {
    draw = textureMesh(canvas, image);
  } catch {
    /* Canvas 2D can still display a restricted texture. */
  }
  const gpu = canvas.getContext('webgl');
  if (!draw) {
    gpu?.getExtension('WEBGL_lose_context')?.loseContext();
    canvas = makeCanvas();
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('No window animation surface');
    draw = (points) => {
      const w = canvas.width / 2,
        h = canvas.height / 2;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      // Draw at device-pixel scanline spacing when a GPU mesh is unavailable.
      for (let i = 0; i < bands; i++) {
        const j = i * 4;
        const y0 = (1 - points[j + 1]) * h,
          y1 = (1 - points[j + 5]) * h;
        for (
          let y = Math.max(0, Math.round(y0)), endY = Math.min(canvas.height, Math.round(y1));
          y < endY;
          y++
        ) {
          const mix = Math.min(1, Math.max(0, (y + 0.5 - y0) / (y1 - y0)));
          const x = points[j] + (points[j + 4] - points[j]) * mix;
          const end = points[j + 2] + (points[j + 6] - points[j + 2]) * mix;
          ctx.drawImage(
            image,
            0,
            Math.min(image.height - 1, ((i + mix) * image.height) / bands),
            image.width,
            1,
            (1 + x) * w,
            y,
            (end - x) * w,
            1,
          );
        }
      }
    };
  }
  shell.append(canvas);
  const points = new Float32Array((bands + 1) * 4);
  return {
    draw(progress: number, to: DOMRect) {
      forEachGenieRow(from, to, progress, bands, (i, x, y, span) => {
        const j = i * 4;
        points[j] = (2 * (x - left)) / width - 1;
        points[j + 2] = (2 * (x + span - left)) / width - 1;
        points[j + 1] = points[j + 3] = 1 - (2 * (y - top)) / height;
      });
      draw(points);
    },
    frame(): Keyframe {
      const near = bands * 4;
      const x = left + ((1 + Math.min(points[0], points[near])) * width) / 2;
      const y = top + ((1 - points[1]) * height) / 2;
      const w = left + ((1 + Math.max(points[2], points[near + 2])) * width) / 2 - x;
      const h = top + ((1 - points[near + 1]) * height) / 2 - y;
      const dx = x + w / 2 - from.left - from.width / 2;
      return {
        opacity: 1,
        transform: `translate(${dx}px, ${y - from.top}px) scale(${w / from.width}, ${h / from.height})`,
      };
    },
    remove() {
      canvas.remove();
      gpu?.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.width = canvas.height = 1;
    },
  };
}
