import { wingPose, type WingMotion } from './wing-motion';

// Digit boundaries traced on a 370 × 640 proof of the original painting.
// Each row crosses the attached arm and four radiating fingers. Values beyond
// the painted tips extend their influence into the transparent texture gutter.
const sections = [
  [0, 36, 41, 47, 53, 60],
  [38, 45, 56, 65, 75, 96],
  [95, 84, 112, 134, 161, 204],
  [166, 115, 153, 183, 211, 269],
  [220, 104, 150, 208, 243, 302],
  [262, 78, 130, 224, 264, 324],
  [320, 64, 165, 236, 283, 346],
  [360, 60, 175, 240, 296, 354],
  [424, 60, 175, 246, 307, 361],
  [514, 60, 175, 246, 311, 358],
  [640, 60, 175, 246, 306, 327],
];
function fingerCoordinate(x: number, y: number) {
  const end = sections.findIndex((row, i) => i > 0 && y <= row[0]);
  const a = sections[end - 1],
    b = sections[end];
  const u = (y - a[0]) / (b[0] - a[0]);
  const ribs = a.slice(1).map((v, i) => v + (b[i + 1] - v) * u);
  for (let i = 1; i < ribs.length; i++) {
    if (x <= ribs[i]) return i - 1 + Math.max(0, (x - ribs[i - 1]) / (ribs[i] - ribs[i - 1]));
  }
  return 4;
}

const viewport = { left: -450, top: -845, width: 2450, height: 2495 };
const vertex = `
attribute vec2 uv;
attribute float digit;
varying vec2 tex;
varying float light;
uniform vec4 joints;
uniform vec2 load;
mat2 turn(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}

vec2 skinRib(float n, vec2 p, vec2 wrist, vec2 hand, vec2 arm) {
  if (n < 0.5) return arm;
  // Each finger has a proximal and a distal phalanx. The outer fingers
  // open farther and their tips keep moving after the downstroke.
  float fan = n * 0.25;
  vec2 joint = n < 1.5 ? vec2(151.,220.) : n < 2.5 ? vec2(224.,262.)
                 : n < 3.5 ? vec2(283.,320.) : vec2(354.,360.);
  float angle = joints.z * (0.45 + 0.55 * fan);
  vec2 proximal = p - wrist;
  vec2 tip = joint - wrist + turn(joints.w * (0.48 + fan * 0.52)) * (p - joint);
  float hinge = smoothstep(joint.y - 24.,joint.y + 24.,p.y);
  return hand + turn(angle) * mix(proximal,tip,hinge);
}

void main(){
  tex=uv;
  vec2 p=uv*vec2(370.,640.), root=vec2(79.,257.), elbow=vec2(115.,166.), wrist=vec2(45.,38.);
  vec2 e=root+turn(joints.x)*(elbow-root);
  vec2 hand=e+turn(joints.x+joints.y)*(wrist-elbow);
  float armBlend=1.-smoothstep(elbow.y-28.,elbow.y+28.,p.y);
  vec2 arm=mix(root+turn(joints.x)*(p-root),e+turn(joints.x+joints.y)*(p-elbow),armBlend);
  float index=floor(digit), web=fract(digit);
  vec2 q=mix(skinRib(index,p,wrist,hand,arm),skinRib(min(4.,index+1.),p,wrist,hand,arm),web);

  // Bank the hand about the wrist-to-shoulder axis. Only the soft tissue
  // between two ribs balloons under air pressure; the ribs carry the load.
  vec2 axis=normalize(hand-root), normal=vec2(-axis.y,axis.x);
  float lever=dot(q-root,normal);
  float sail=sin(3.141593*web)*smoothstep(45.,280.,p.y);
  q+=normal*(lever*(cos(load.x)-1.) + sail*load.y*5.);
  q.y-=lever*sin(load.x)*0.22;
  light=1.+0.035*sin(load.x)*digit*0.25 + 0.035*sail*load.y;
  vec2 screen=(q*vec2(700./370.,1207./640.)-vec2(${viewport.left}.0,${viewport.top}.0))/vec2(${viewport.width}.0,${viewport.height}.0);
  gl_Position=vec4(screen*vec2(2.,-2.)+vec2(-1.,1.),0.,1.);
}`;
const fragment = `precision mediump float;varying vec2 tex;varying float light;uniform sampler2D painting;
void main(){vec4 color=texture2D(painting,tex);gl_FragColor=vec4(color.rgb*light,color.a);}`;

export function wingMesh(rig: HTMLElement) {
  const slot = rig.querySelector<HTMLElement>('[data-limb="wing"] .articulation')!;
  const image = slot.querySelector('img')!;
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', {
    alpha: true,
    depth: false,
    stencil: false,
    antialias: true,
  });
  if (!gl || !image.naturalWidth) return;
  const program = gl.createProgram()!;
  for (const [kind, code] of [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ] as const) {
    const shader = gl.createShader(kind)!;
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    gl.deleteProgram(program);
    return;
  }
  gl.useProgram(program);
  const vertices: number[] = [],
    indices: number[] = [];
  const cols = 40,
    rows = 64;
  for (let y = 0; y <= rows; y++)
    for (let x = 0; x <= cols; x++) {
      vertices.push(x / cols, y / rows, fingerCoordinate((x / cols) * 370, (y / rows) * 640));
      if (x < cols && y < rows) {
        const i = y * (cols + 1) + x;
        indices.push(i, i + 1, i + cols + 1, i + 1, i + cols + 2, i + cols + 1);
      }
    }
  const points = gl.createBuffer(),
    triangles = gl.createBuffer(),
    texture = gl.createTexture();
  gl.bindBuffer(gl.ARRAY_BUFFER, points);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(vertices), gl.STATIC_DRAW);
  const attr = gl.getAttribLocation(program, 'uv');
  gl.enableVertexAttribArray(attr);
  gl.vertexAttribPointer(attr, 2, gl.FLOAT, false, 12, 0);
  const digit = gl.getAttribLocation(program, 'digit');
  gl.enableVertexAttribArray(digit);
  gl.vertexAttribPointer(digit, 1, gl.FLOAT, false, 12, 8);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, triangles);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices), gl.STATIC_DRAW);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
  for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T])
    gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE);
  for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
    gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR);
  const joints = gl.getUniformLocation(program, 'joints');
  const load = gl.getUniformLocation(program, 'load');
  Object.assign(canvas.style, {
    position: 'absolute',
    pointerEvents: 'none',
    left: (100 * viewport.left) / 700 + '%',
    top: (100 * viewport.top) / 1207 + '%',
    width: (100 * viewport.width) / 700 + '%',
    height: (100 * viewport.height) / 1207 + '%',
  });
  canvas.hidden = true;
  slot.append(canvas);
  let previous: WingMotion | undefined;
  let blendStart = 0;
  const current = new Float32Array(7),
    origin = new Float32Array(7);
  const draw = () => {
    gl.uniform4f(joints, current[0], current[1], current[2], current[3]);
    gl.uniform2f(load, current[4], current[5]);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
  };
  const size = () => {
    const width = Math.min(
      1200,
      Math.max(
        128,
        Math.ceil(slot.offsetWidth * (viewport.width / 700) * Math.min(devicePixelRatio, 2)),
      ),
    );
    if (
      canvas.width === width &&
      canvas.height === Math.round((width * viewport.height) / viewport.width)
    )
      return;
    canvas.width = width;
    canvas.height = Math.round((width * viewport.height) / viewport.width);
    gl.viewport(0, 0, canvas.width, canvas.height);
    if (!canvas.hidden) draw();
  };
  const observer = new ResizeObserver(size);
  observer.observe(slot);
  size();
  function rest() {
    canvas.hidden = true;
    image.style.removeProperty('visibility');
  }
  canvas.addEventListener('webglcontextlost', rest);
  return {
    get available() {
      return !gl.isContextLost();
    },
    paint(id: WingMotion, phase: number, intensity = 1, amplitude = 1, blend = false) {
      if (gl.isContextLost()) {
        rest();
        return;
      }
      const p = wingPose(id, phase, intensity, amplitude);
      const pose = [p.shoulder, p.elbow, p.spread, p.curl, p.bank, p.pressure, p.recoil];
      const now = performance.now();
      if (previous !== id) {
        origin.set(current);
        blendStart = now;
        previous = id;
      }
      const t = blend ? Math.min(1, (now - blendStart) / 150) : 1;
      const ease = t * t * (3 - 2 * t);
      for (let i = 0; i < current.length; i++)
        current[i] = origin[i] + (pose[i] - origin[i]) * ease;
      draw();
      canvas.hidden = false;
      image.style.visibility = 'hidden';
      return current[6];
    },
    rest,
    dispose() {
      rest();
      observer.disconnect();
      gl.deleteTexture(texture);
      gl.deleteBuffer(points);
      gl.deleteBuffer(triangles);
      gl.deleteProgram(program);
      canvas.remove();
      gl.getExtension('WEBGL_lose_context')?.loseContext();
    },
  };
}
