// The resume's rows of photos on the inside of a round wall around the viewer.
// The rows are the same ones the flat background has: each keeps its own photo
// size, speed and brightness. The wall is centered on the screen, so left and
// right, top and bottom bend the same. One canvas and one picture, so nothing in
// the page has to be laid out or painted while it moves.

const STRIPS = 12;
const MAX_PIXEL_RATIO = 2;
const MAX_ROWS = 64;

const VERTEX = `#version 300 es
precision highp float;
layout(location = 0) in vec2 corner;
layout(location = 1) in vec4 place;
layout(location = 2) in vec4 sheet;
layout(location = 3) in vec3 line;
uniform vec2 view;
uniform float radius;
uniform float moved[${MAX_ROWS}];
uniform float ratio;
out vec2 uv;
out float alpha;
void main() {
  // The eye is on the wall behind the viewer. From there a photo keeps its own
  // proportions wherever it is on the wall.
  // line: which row, how long it is before it repeats, how bright it is.
  float along = mod(place.x + moved[int(line.x)] + line.y * 0.5, line.y) - line.y * 0.5;
  float middle = along / radius;
  float angle = middle + (corner.x - 0.5) * place.z / radius;
  float depth = (1.0 + cos(angle)) * 0.5;
  float y = place.y + (corner.y - 0.5) * place.w;
  uv = sheet.xy + corner * sheet.zw;
  float near = clamp((1.0 / max(depth, 0.05) - 1.0) / (ratio - 1.0), 0.0, 1.0);
  alpha = line.z * mix(0.8, 1.25, near);
  gl_Position = vec4(radius * sin(angle) / (view.x * 0.5), -y / (view.y * 0.5), 0.0, depth);
  // Behind the viewer the wall has no place on the screen: a photo there would
  // be pulled across all of it.
  if (abs(middle) > 2.2) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`;

const FRAGMENT = `#version 300 es
precision mediump float;
uniform sampler2D photos;
in highp vec2 uv;
in float alpha;
out vec4 color;
void main() {
  color = vec4(texture(photos, uv).rgb * alpha, alpha);
}`;

function compile(gl) {
  const program = gl.createProgram();
  [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]].forEach(([type, source]) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.warn(gl.getShaderInfoLog(shader));
    }
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  });
  gl.linkProgram(program);
  return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
}

// most: how many times larger a photo is at the sides than in the middle. A
// narrow phone gets less, or its short rows would bend steeply.
// reach: how much of the wall, measured along it, the screen shows.
export function planWall(width, height, { most, perAspect }) {
  const ratio = 1 + Math.min(most - 1, perAspect * (width / height));
  const half = Math.acos(2 / ratio - 1);
  const radius = width / 4 / Math.tan(half / 2);
  return { ratio, radius, reach: 2 * half * radius };
}

// Safari can refuse a picture it has not unpacked yet and then draws dark
// squares. A copy on a canvas is always unpacked.
function sendPicture(gl, image) {
  const send = (source) => {
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, source);
    return gl.getError() === gl.NO_ERROR;
  };
  if (send(image)) return true;
  const copy = document.createElement('canvas');
  copy.width = image.naturalWidth;
  copy.height = image.naturalHeight;
  copy.getContext('2d').drawImage(image, 0, 0);
  const sent = send(copy);
  copy.width = 0;
  return sent;
}

export function createPhotoTube(root, image) {
  const canvas = document.createElement('canvas');
  canvas.className = 'resume-backdrop-tube';
  const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, depth: false });
  if (!gl || gl.getParameter(gl.MAX_TEXTURE_SIZE) < image.naturalWidth) return null;

  let program = null;
  let at = {};
  let cells = null;
  let frame = 0;
  let scene = null;
  let count = 0;
  const moved = new Float32Array(MAX_ROWS);

  const setup = () => {
    program = compile(gl);
    if (!program) return false;
    at = {};
    ['view', 'radius', 'moved', 'ratio']
      .forEach((name) => { at[name] = gl.getUniformLocation(program, name); });

    const corners = [];
    for (let i = 0; i <= STRIPS; i += 1) corners.push(i / STRIPS, 0, i / STRIPS, 1);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(corners), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    if (!sendPicture(gl, image)) return false;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    // The photos sit 4 px apart on the sheet; a smaller copy would mix them.
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAX_LEVEL, 1);
    gl.generateMipmap(gl.TEXTURE_2D);

    gl.useProgram(program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    return true;
  };

  const draw = (now) => {
    const { width, height, wall, rows, started, still } = scene;
    const seconds = still ? 0 : (now - started) / 1000;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform2f(at.view, width, height);
    gl.uniform1f(at.radius, wall.radius);
    gl.uniform1f(at.ratio, wall.ratio);
    rows.forEach((row, index) => {
      moved[index] = (row.phase * row.copyWidth + row.speed * seconds) % row.copyWidth;
    });
    gl.uniform1fv(at.moved, moved);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, (STRIPS + 1) * 2, count);
  };

  const tick = (now) => {
    draw(now);
    frame = window.requestAnimationFrame(tick);
  };

  const start = () => {
    window.cancelAnimationFrame(frame);
    if (!scene || gl.isContextLost()) return;
    gl.deleteBuffer(cells);
    cells = gl.createBuffer();
    const data = [];
    scene.rows.forEach((row, index) => {
      row.placed.forEach((item) => {
        // Half a pixel in from the edge, so a neighbor on the sheet stays out.
        data.push(
          item.left + item.width / 2,
          index * scene.stride + item.top + item.height / 2 - scene.height / 2,
          item.width, item.height,
          (item.x + 0.5) / image.naturalWidth, (item.y + 0.5) / image.naturalHeight,
          (item.sheetWidth - 1) / image.naturalWidth, (item.sheetHeight - 1) / image.naturalHeight,
          index, row.copyWidth, row.opacity
        );
      });
    });
    count = data.length / 11;
    gl.bindBuffer(gl.ARRAY_BUFFER, cells);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(data), gl.STATIC_DRAW);
    [[1, 4, 0], [2, 4, 16], [3, 3, 32]].forEach(([slot, size, offset]) => {
      gl.enableVertexAttribArray(slot);
      gl.vertexAttribPointer(slot, size, gl.FLOAT, false, 44, offset);
      gl.vertexAttribDivisor(slot, 1);
    });
    if (scene.still) draw(0);
    else frame = window.requestAnimationFrame(tick);
  };

  const onLost = (event) => {
    event.preventDefault();
    window.cancelAnimationFrame(frame);
  };
  const onRestored = () => {
    cells = null;
    if (setup()) start();
  };

  if (!setup()) return null;
  canvas.addEventListener('webglcontextlost', onLost);
  canvas.addEventListener('webglcontextrestored', onRestored);

  return {
    show(wall, rows, stride, still) {
      const width = root.clientWidth;
      const height = root.clientHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      scene = {
        wall, rows: rows.slice(0, MAX_ROWS), stride, still, width, height,
        started: performance.now(),
      };
      if (!canvas.isConnected) root.appendChild(canvas);
      start();
    },
    destroy() {
      window.cancelAnimationFrame(frame);
      canvas.removeEventListener('webglcontextlost', onLost);
      canvas.removeEventListener('webglcontextrestored', onRestored);
      gl.getExtension('WEBGL_lose_context')?.loseContext();
      canvas.remove();
    },
  };
}
