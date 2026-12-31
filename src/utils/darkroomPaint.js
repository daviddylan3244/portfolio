// Draws the darkroom's line into a canvas: the shadows on the wall, the rope, the
// sheets of paper and their clothespins. Plain WebGL 2, so the site needs no new
// package. Returns null where a browser has none.
import { turnOf } from './darkroomLine';

// The wall is this far behind the rope, and the eye this far in front of it.
export const WALL = 54;
export const EYE = 1500;

const GRID = 22;

const HEAD = `#version 300 es
precision highp float;
uniform vec4 uStage;
uniform vec2 uSize;
uniform mat3 uTurn;
uniform vec3 uAt;
vec4 seen(vec3 place) {
  float near = 1. - place.z / ${EYE}.;
  vec2 screen = uStage.zw + (place.xy - uStage.zw) / near;
  return vec4((screen / uStage.xy * 2. - 1.) * vec2(1., -1.) * near, -place.z / 2000. * near, near);
}
`;

// Keep bend() in sync with bendAt() in darkroomLine.js.
const PAPER = `
uniform vec2 uClip;
uniform vec4 uBend;
uniform vec4 uBendMore;
float bend(vec2 at) {
  float across = 2. * at.x - 1.;
  vec2 side = max(vec2(-across, across), 0.);
  float low = at.y * at.y * at.y * at.y;
  return uBend.x * (across * across - .33) * (.6 + .4 * at.y)
    + uBend.y * at.y * at.y
    + uBend.z * across * at.y
    + uBend.w * (.65 - .35 * across) * at.y * sin(3.4 * across + 1.6 * at.y + uBendMore.x)
    + dot(uBendMore.yz, side * side * side) * low;
}
vec3 onPaper(vec2 at) {
  return vec3((at - vec2(.5, 0.)) * uSize + vec2(-uClip.x, uClip.y), bend(at));
}
`;

const SHEET_VERTEX = `${HEAD}${PAPER}
in vec2 aAt;
out vec2 vAt;
out vec3 vPlace;
void main() {
  vPlace = uTurn * onPaper(aAt) + uAt;
  vAt = aAt;
  gl_Position = seen(vPlace);
}`;

const SHEET_PIXEL = `#version 300 es
precision highp float;
uniform sampler2D uPicture;
uniform vec4 uStage;
uniform vec2 uSize;
uniform mat3 uTurn;
${PAPER}
uniform vec4 uWhite;
uniform vec4 uLook;
uniform float uUnit;
in vec2 vAt;
in vec3 vPlace;
out vec4 color;
// Keep in sync with shadeOf() in darkroomLine.js.
float shadeOf(vec3 n) {
  return clamp(1. + (max(dot(n, vec3(-.3, -.5, .81)), 0.) / .81 - 1.) * 1.65, .42, 1.16);
}
vec3 facing() {
  const float E = .004;
  float across = (bend(vAt + vec2(E, 0.)) - bend(vAt - vec2(E, 0.))) / (2. * E * uSize.x);
  float down = (bend(vAt + vec2(0., E)) - bend(vAt - vec2(0., E))) / (2. * E * uSize.y);
  // The clip presses a small dent into the paper.
  vec2 off = (vAt - vec2(.5, 0.)) * uSize - uClip.x * vec2(1., 0.);
  float dent = exp(-dot(off, off) / (uBendMore.w * uBendMore.w)) / uBendMore.w;
  return uTurn * normalize(vec3(-across - .14 * off.x * dent, -down - .1 * off.y * dent, 1.));
}
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float slope(vec2 corner, vec2 to) {
  float turn = hash(corner) * 6.2832;
  return dot(vec2(cos(turn), sin(turn)), to);
}
float cloud(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * f * (f * (f * 6. - 15.) + 10.);
  vec2 e = vec2(1., 0.);
  float low = mix(slope(i, f), slope(i + e, f - e), u.x);
  float high = mix(slope(i + e.yx, f - e.yx), slope(i + e.xx, f - e.xx), u.x);
  return clamp(.5 + .75 * mix(low, high, u.y), 0., 1.);
}
void main() {
  float shown = uLook.x;
  float inColor = uLook.y;
  float lit = uLook.z;
  vec2 px = vAt * uSize;
  vec2 box = uSize - uWhite.xy - uWhite.zw;
  vec2 at = (px - uWhite.xy) / box;
  vec2 deep = min(at, 1. - at) * box / max(fwidth(px), 1e-4);
  float inside = clamp(min(deep.x, deep.y) + .5, 0., 1.);
  vec3 photo = texture(uPicture, clamp(at, 0., 1.), -.6).rgb;
  float tone = dot(photo, vec3(.299, .587, .114));
  vec3 gray = vec3(clamp(((tone - .5) * .94 + .5) * 1.04, 0., 1.));

  // In the tray the dark parts of a picture come first and the light ones last, and
  // no corner of the paper is quite as quick as the other.
  vec2 patch_ = px / uUnit;
  float uneven = cloud(patch_ * .011 + uLook.w) * .6 + cloud(patch_.yx * .027 - uLook.w) * .28 + cloud(patch_ * .08) * .12;
  float here = clamp(shown * 1.5 - uneven * .5, 0., 1.);
  float late = tone * .56;
  float there = smoothstep(late, late + .44, here);
  vec3 paper = vec3(1., .992, .973);
  vec3 sheet = mix(paper, mix(gray, photo, inColor), inside * there);

  vec3 n = normalize(facing());
  bool back = n.z < 0.;
  if (back) {
    n = -n;
    sheet = vec3(.885, .86, .81);
  }
  vec3 eye = normalize(vec3(uStage.zw - vPlace.xy, ${EYE}. - vPlace.z));
  float shade = shadeOf(n);
  shade = max(shade, mix(shade, .78, .55));
  // Turned over it gets the light that comes back from the walls.
  if (back) shade = mix(.74, 1.08, (shade - .42) / .74) + .05 * (vAt.y - .5);
  shade *= mix(.8, 1., lit);
  // the lamp's reflection, which runs over the glossy paper as it moves
  float gloss = max(dot(reflect(-eye, n), normalize(vec3(-.42, -.5, .76))), 0.);
  gloss = (pow(gloss, 22.) * .24 + pow(gloss, 140.) * .14) * mix(.55, 1., lit);
  vec2 rim = min(px, uSize - px);
  float edge = mix(.8, 1., smoothstep(0., 1.3, min(rim.x, rim.y)));
  // a trace of noise, or the soft light on it would show steps
  float grain = (hash(gl_FragCoord.xy) - .5) / 128.;
  color = vec4(sheet * shade * edge + gloss * (back ? .3 : 1.) + grain, 1.);
}`;

const SHADOW_VERTEX = `${HEAD}${PAPER}
uniform vec4 uCast;
uniform float uSoft;
in vec2 aAt;
out vec2 vPx;
void main() {
  vec2 more = 2.6 * uSoft / uSize;
  vec2 at = aAt * (1. + 2. * more) - more;
  vec3 place = uTurn * onPaper(at) + uAt;
  // Down to the wall, away from the lamp. Without a wall it stays where it is.
  float up = uCast.z > 0. ? max(place.z + uCast.z, 2.) : 0.;
  place += vec3(uCast.xy * (uCast.z > 0. ? up : 1.), -up);
  vPx = at * uSize;
  gl_Position = seen(place);
}`;

const SHADOW_PIXEL = `#version 300 es
precision highp float;
uniform vec2 uSize;
uniform float uSoft;
uniform float uDark;
in vec2 vPx;
out vec4 color;
vec2 ramp(vec2 x) {
  return .5 + .5 * sign(x) * sqrt(1. - exp(-x * x * .64));
}
void main() {
  vec2 dark = ramp(vPx / uSoft) - ramp((vPx - uSize) / uSoft);
  color = vec4(0., 0., 0., dark.x * dark.y * uDark);
}`;

// The label of a sheet that falls: it bends on with the paper it sticks to.
const TAPE_VERTEX = `${HEAD}${PAPER}
uniform vec4 uTape;
uniform vec2 uTilt;
in vec2 aAt;
out vec2 vAt;
out vec3 vFacing;
void main() {
  vec2 px = aAt * uTape.zw;
  vec2 at = (uTape.xy + vec2(px.x * uTilt.x - px.y * uTilt.y, px.x * uTilt.y + px.y * uTilt.x)) / uSize;
  // A label may be wider than its paper: out there it goes straight on.
  vec2 on = clamp(at, vec2(.02, .5), vec2(.98, 1.05));
  const float E = .02;
  float across = (bend(on + vec2(E, 0.)) - bend(on - vec2(E, 0.))) / (2. * E);
  float down = (bend(on + vec2(0., E)) - bend(on - vec2(0., E))) / (2. * E);
  vFacing = uTurn * normalize(vec3(-across / uSize.x, -down / uSize.y, 1.));
  vAt = aAt;
  gl_Position = seen(uTurn * vec3(onPaper(at).xy, bend(on) + (at.x - on.x) * across + (at.y - on.y) * down + 1.) + uAt);
}`;

const TAPE_PIXEL = `#version 300 es
precision highp float;
uniform sampler2D uPicture;
in vec2 vAt;
in vec3 vFacing;
out vec4 color;
void main() {
  vec4 tape = texture(uPicture, vAt, -.5);
  vec3 n = normalize(vFacing);
  if (n.z < 0.) {
    n = -n;
    tape.rgb = vec3(.86, .81, .69) * tape.a;
  }
  float shade = clamp(1. + (max(dot(n, vec3(-.3, -.5, .81)), 0.) / .81 - 1.) * 1.65, .42, 1.16);
  shade = max(shade, mix(shade, .78, .55));
  color = vec4(tape.rgb * shade, tape.a);
}`;

const ROPE_VERTEX = `#version 300 es
precision highp float;
uniform vec4 uStage;
uniform vec4 uRope;
in vec4 aRope;
out vec2 vRope;
void main() {
  vRope = aRope.zw * vec2(1., uRope.x + uRope.z);
  vec2 screen = aRope.xy + uRope.yy * vec2(.28, 1.);
  gl_Position = vec4((screen / uStage.xy * 2. - 1.) * vec2(1., -1.), 0., 1.);
}`;

const ROPE_PIXEL = `#version 300 es
precision highp float;
uniform vec4 uRope;
in vec2 vRope;
out vec4 color;
void main() {
  float half_ = uRope.x;
  float off = vRope.y / half_;
  if (uRope.y > 0.) {
    color = vec4(0., 0., 0., .42 * exp(-vRope.y * vRope.y / (uRope.z * uRope.z * .22)));
    return;
  }
  float cover = clamp((half_ - abs(vRope.y)) * uRope.w + .5, 0., 1.);
  float strand = fract(vRope.x / (half_ * 3.1) + off * .42);
  float ridge = .56 + .44 * sin(3.14159 * strand);
  float round_ = .55 + .45 * sqrt(max(0., 1. - off * off)) - .14 * off;
  color = vec4(vec3(.89, .835, .72) * ridge * round_ * 1.12, 1.) * cover;
}`;

const PIN_VERTEX = `${HEAD}
uniform vec4 uPin;
in vec2 aAt;
out vec2 vAt;
void main() {
  vAt = vec2(uPin.w > 0. ? aAt.x : 1. - aAt.x, aAt.y);
  gl_Position = seen(uTurn * vec3((aAt.x - .5) * uPin.x, uPin.y + aAt.y * uPin.z, 5.) + uAt);
}`;

const PIN_PIXEL = `#version 300 es
precision highp float;
uniform sampler2D uPicture;
in vec2 vAt;
out vec4 color;
void main() {
  color = texture(uPicture, vAt, -.4);
}`;

const HOLE_VERTEX = `#version 300 es
precision highp float;
uniform vec4 uStage;
in vec2 aAt;
void main() {
  gl_Position = vec4((aAt / uStage.xy * 2. - 1.) * vec2(1., -1.), 0., 1.);
}`;

const HOLE_PIXEL = `#version 300 es
precision highp float;
out vec4 color;
void main() {
  color = vec4(1.);
}`;

// What somebody plays with is in front of everything else, the last one they took on top.
// Gives [sheet, how big its clothespin is].
export const inFront = (lines) => lines
    .flatMap((line) => line.sheets
        .filter((sheet) => sheet.front && !sheet.falling)
        .map((sheet) => [sheet, line.pinSize]))
    .sort(([a], [b]) => a.front - b.front);

// The other sheets at the same clothespin, the last one first: each is turned a little
// differently, and nothing is on them.
const TURNED = [-0.06, 0.05, -0.115];
export const behindOf = (sheet) => TURNED.slice(0, sheet.behind || 0).map((turn, i) => ({
    ...sheet,
    id: '',
    behind: 0,
    shown: 0,
    askew: sheet.askew + turn,
    ...(sheet.falling ? { x: sheet.x + 4 * (i + 1), y: sheet.y + 3 * (i + 1) } : null),
})).reverse();

// A wooden clothespin from the side, drawn big and used small: 13 x 52 px, the rope
// goes through it 17 px below its upper end.
export const PIN = { width: 18, height: 56, top: -19 };
export const drawPin = () => {
    const canvas = document.createElement('canvas');
    const big = 8;
    canvas.width = PIN.width * big;
    canvas.height = PIN.height * big;
    const c = canvas.getContext('2d');
    c.scale(big, big);
    c.translate(PIN.width / 2, 2);
    const leg = (side) => {
        c.save();
        c.scale(side, 1);
        c.beginPath();
        c.moveTo(1.9, 0.6);
        c.quadraticCurveTo(4.4, -0.4, 5.7, 1.4);
        c.bezierCurveTo(6.5, 9, 7, 15, 6.7, 22);
        c.bezierCurveTo(6.6, 32, 6, 42, 4.6, 51);
        c.quadraticCurveTo(2.6, 52.6, 0.5, 51.6);
        c.lineTo(0.35, 41);
        c.quadraticCurveTo(2.3, 38.4, 0.35, 35.6);
        c.lineTo(0.35, 22);
        c.quadraticCurveTo(0.9, 10, 1.9, 0.6);
        c.closePath();
        const wood = c.createLinearGradient(0, 0, 7, 0);
        if (side > 0) {
            [[0, '#8f6a3b'], [0.18, '#c89b5f'], [0.6, '#dcb377'], [1, '#a77a44']].forEach((stop) => wood.addColorStop(...stop));
        } else {
            [[0, '#a37844'], [0.2, '#e6bf86'], [0.62, '#efcd97'], [1, '#c4955a']].forEach((stop) => wood.addColorStop(...stop));
        }
        c.fillStyle = wood;
        c.fill();
        c.clip();
        c.lineWidth = 0.35;
        for (let i = 0; i < 7; i += 1) {
            c.strokeStyle = `rgba(104, 66, 28, ${0.12 + 0.07 * (i % 3)})`;
            c.beginPath();
            c.moveTo(0.8 + i * 0.95, -1);
            c.bezierCurveTo(1.4 + i * 0.9, 16, 0.4 + i, 34, 0.9 + i * 0.8, 54);
            c.stroke();
        }
        const end = c.createLinearGradient(0, 44, 0, 53);
        end.addColorStop(0, 'rgba(60, 34, 12, 0)');
        end.addColorStop(1, 'rgba(60, 34, 12, 0.35)');
        c.fillStyle = end;
        c.fillRect(-1, 44, 10, 10);
        c.restore();
    };
    leg(1);
    leg(-1);
    // the spring
    for (let i = 0; i < 3; i += 1) {
        const y = 20.4 + i * 2.1;
        const steel = c.createLinearGradient(-8, 0, 8, 0);
        [[0, '#5b5f63'], [0.3, '#e8ebed'], [0.55, '#a5aaae'], [1, '#4d5155']].forEach((stop) => steel.addColorStop(...stop));
        c.strokeStyle = 'rgba(30, 18, 8, 0.45)';
        c.lineWidth = 2.1;
        c.lineCap = 'round';
        c.beginPath();
        c.moveTo(-6.9, y + 0.5);
        c.lineTo(6.9, y + 0.2);
        c.stroke();
        c.strokeStyle = steel;
        c.lineWidth = 1.5;
        c.beginPath();
        c.moveTo(-7, y + 0.2);
        c.lineTo(7, y - 0.2);
        c.stroke();
    }
    return canvas;
};

export const createPaint = (canvas) => {
    const gl = canvas.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true, depth: true });
    if (!gl) return null;

    const compile = (type, source) => {
        const shader = gl.createShader(type);
        gl.shaderSource(shader, source);
        gl.compileShader(shader);
        return shader;
    };
    const build = (vertex, pixel, attribute) => {
        const program = gl.createProgram();
        gl.attachShader(program, compile(gl.VERTEX_SHADER, vertex));
        gl.attachShader(program, compile(gl.FRAGMENT_SHADER, pixel));
        gl.bindAttribLocation(program, 0, attribute);
        gl.linkProgram(program);
        if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
            const why = gl.getProgramInfoLog(program)
                || gl.getAttachedShaders(program).map((shader) => gl.getShaderInfoLog(shader)).join('\n');
            throw new Error(why || 'The darkroom could not be drawn.');
        }
        const places = {};
        const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
        for (let i = 0; i < count; i += 1) {
            const { name } = gl.getActiveUniform(program, i);
            places[name] = gl.getUniformLocation(program, name);
        }
        return { program, at: places };
    };

    let sheetProgram;
    let shadowProgram;
    let ropeProgram;
    let pinProgram;
    let holeProgram;
    let tapeProgram;
    try {
        sheetProgram = build(SHEET_VERTEX, SHEET_PIXEL, 'aAt');
        shadowProgram = build(SHADOW_VERTEX, SHADOW_PIXEL, 'aAt');
        ropeProgram = build(ROPE_VERTEX, ROPE_PIXEL, 'aRope');
        pinProgram = build(PIN_VERTEX, PIN_PIXEL, 'aAt');
        tapeProgram = build(TAPE_VERTEX, TAPE_PIXEL, 'aAt');
        holeProgram = build(HOLE_VERTEX, HOLE_PIXEL, 'aAt');
    } catch (error) {
        console.error(error);
        return null;
    }

    // one net of small squares for every sheet
    const net = gl.createVertexArray();
    gl.bindVertexArray(net);
    const points = new Float32Array((GRID + 1) * (GRID + 1) * 2);
    const corners = new Uint16Array(GRID * GRID * 6);
    for (let y = 0, p = 0; y <= GRID; y += 1) {
        for (let x = 0; x <= GRID; x += 1) {
            points[p] = x / GRID;
            points[p + 1] = y / GRID;
            p += 2;
        }
    }
    for (let y = 0, c = 0; y < GRID; y += 1) {
        for (let x = 0; x < GRID; x += 1) {
            const a = y * (GRID + 1) + x;
            const b = a + GRID + 1;
            corners.set([a, b, a + 1, a + 1, b, b + 1], c);
            c += 6;
        }
    }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, corners, gl.STATIC_DRAW);

    const ropeNet = gl.createVertexArray();
    gl.bindVertexArray(ropeNet);
    const ropeBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, ropeBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    let ropePoints = new Float32Array(0);

    const holeNet = gl.createVertexArray();
    gl.bindVertexArray(holeNet);
    const holeBuffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, holeBuffer);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const sharper = gl.getExtension('EXT_texture_filter_anisotropic');
    const load = (source) => {
        const texture = gl.createTexture();
        gl.bindTexture(gl.TEXTURE_2D, texture);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, source);
        gl.generateMipmap(gl.TEXTURE_2D);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        if (sharper) gl.texParameterf(gl.TEXTURE_2D, sharper.TEXTURE_MAX_ANISOTROPY_EXT, 4);
        return texture;
    };
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
    const pinPicture = load(drawPin());
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    const pictures = new Map();
    const tapes = new Map();

    const stage = { width: 1, height: 1, eyeX: 0, eyeY: 0, sharp: 1 };
    const use = ({ program, at }) => {
        gl.useProgram(program);
        gl.uniform4f(at.uStage, stage.width, stage.height, stage.eyeX, stage.eyeY);
        return at;
    };
    const place = (at, sheet, turn) => {
        gl.uniformMatrix3fv(at.uTurn, false, turn);
        gl.uniform3f(at.uAt, sheet.x, sheet.y, sheet.z || 0);
        gl.uniform2f(at.uSize, sheet.width, sheet.height);
        gl.uniform2f(at.uClip, sheet.clip, sheet.hold);
        gl.uniform4f(at.uBend, sheet.curl, sheet.lag, sheet.twist, sheet.wave);
        gl.uniform4f(at.uBendMore, sheet.wavePhase, sheet.cornerLeft, sheet.cornerRight, 26 * sheet.unit);
    };
    const drawNet = () => gl.drawElements(gl.TRIANGLES, corners.length, gl.UNSIGNED_SHORT, 0);

    const strokeRope = (count, thick, unit) => {
        const wide = thick / 2 + 1;
        const soft = 5 * unit + 2;
        const at = use(ropeProgram);
        gl.bindVertexArray(ropeNet);
        gl.bindBuffer(gl.ARRAY_BUFFER, ropeBuffer);
        const sent = ropePoints.subarray(0, count * 8);
        const spread = (much) => {
            for (let i = 0; i < count; i += 1) {
                const o = i * 8;
                const [mx, my] = [(sent[o] + sent[o + 4]) / 2, (sent[o + 1] + sent[o + 5]) / 2];
                const [dx, dy] = [sent[o + 4] - mx, sent[o + 5] - my];
                const f = much / Math.hypot(dx, dy);
                sent[o] = mx - dx * f;
                sent[o + 1] = my - dy * f;
                sent[o + 4] = mx + dx * f;
                sent[o + 5] = my + dy * f;
            }
            gl.bufferData(gl.ARRAY_BUFFER, sent, gl.STREAM_DRAW);
        };
        spread(thick / 2 + soft);
        gl.uniform4f(at.uRope, thick / 2, WALL * 0.36, soft, stage.sharp);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, count * 2);
        spread(wide);
        gl.uniform4f(at.uRope, thick / 2, 0, 1, stage.sharp);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, count * 2);
    };

    const drawRope = (line, thick) => {
        const every = 5;
        const count = Math.ceil(stage.width / every) + 3;
        if (ropePoints.length < count * 8) ropePoints = new Float32Array(count * 8);
        for (let i = 0; i < count; i += 1) {
            const x = (i - 1) * every;
            const { y, slope } = line.ropeAt(x);
            const way = line.wayAt(x);
            const long = Math.hypot(1, slope);
            const [nx, ny] = [-slope / long, 1 / long];
            ropePoints.set([x - nx, y - ny, x - way, -1, x + nx, y + ny, x - way, 1], i * 8);
        }
        strokeRope(count, thick, line.unit);
    };

    // The same for one that hangs loose: from point to point, wherever they are.
    const drawLoose = ({ x, y, along }, thick, unit) => {
        const count = x.length;
        if (ropePoints.length < count * 8) ropePoints = new Float32Array(count * 8);
        let at = -along;
        for (let i = 0; i < count; i += 1) {
            const [a, b] = [Math.max(0, i - 1), Math.min(count - 1, i + 1)];
            const [dx, dy] = [x[b] - x[a], y[b] - y[a]];
            const long = Math.hypot(dx, dy) || 1;
            const [nx, ny] = [-dy / long, dx / long];
            if (i) at += Math.hypot(x[i] - x[i - 1], y[i] - y[i - 1]);
            ropePoints.set([x[i] - nx, y[i] - ny, at, -1, x[i] + nx, y[i] + ny, at, 1], i * 8);
        }
        strokeRope(count, thick, unit);
    };

    // While a print passes in front of the others the canvas lies over their labels. Each
    // of those is seen through a hole, given as its outline.
    const cut = ({ hole }) => {
        if (!hole) return;
        const middle = [0, 1].map((i) => hole.reduce((sum, point) => sum + point[i], 0) / hole.length);
        use(holeProgram);
        gl.bindVertexArray(holeNet);
        gl.bindBuffer(gl.ARRAY_BUFFER, holeBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([middle, ...hole, hole[0]].flat()), gl.STREAM_DRAW);
        gl.blendFunc(gl.ZERO, gl.ONE_MINUS_SRC_ALPHA);
        gl.drawArrays(gl.TRIANGLE_FAN, 0, hole.length + 2);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    };

    // Each program is used once where nobody sees it. The first use takes the graphics
    // chip a moment, and that should not be while the first sheet comes in.
    const warmUp = () => {
        gl.viewport(0, 0, 1, 1);
        gl.clearColor(0, 0, 0, 0);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.bindTexture(gl.TEXTURE_2D, pinPicture);
        [sheetProgram, shadowProgram, pinProgram, tapeProgram].forEach((program) => {
            const at = use(program);
            gl.bindVertexArray(net);
            gl.uniform2f(at.uSize, 1, 1);
            drawNet();
        });
        use(ropeProgram);
        gl.bindVertexArray(ropeNet);
        gl.bindBuffer(gl.ARRAY_BUFFER, ropeBuffer);
        gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(16), gl.STREAM_DRAW);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
        cut({ hole: [[0, 0], [1, 0], [0, 1]] });
        gl.clear(gl.COLOR_BUFFER_BIT);
        gl.flush();
    };
    warmUp();

    return {
        resize({ width, height, eyeX, eyeY, sharp }) {
            Object.assign(stage, { width, height, eyeX, eyeY, sharp });
            const [w, h] = [Math.round(width * sharp), Math.round(height * sharp)];
            if (canvas.width !== w) canvas.width = w;
            if (canvas.height !== h) canvas.height = h;
            gl.viewport(0, 0, w, h);
        },

        // The picture of a sheet. Drawn into a small canvas first, which puts a photo
        // the right way up and lets go of the big one.
        setPicture(id, image) {
            const most = 800;
            const [width, height] = [image.naturalWidth || image.width, image.naturalHeight || image.height];
            const less = Math.min(1, most / Math.max(width, height));
            const copy = document.createElement('canvas');
            copy.width = Math.round(width * less);
            copy.height = Math.round(height * less);
            const c = copy.getContext('2d');
            c.imageSmoothingQuality = 'high';
            c.drawImage(image, 0, 0, copy.width, copy.height);
            gl.deleteTexture(pictures.get(id) || null);
            pictures.set(id, load(copy));
            copy.width = 0;
        },
        hasPicture: (id) => pictures.has(id),
        // The label of a sheet, drawn (labelPicture.js), and where on the paper it sticks.
        setTape(id, canvas_, where) {
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
            tapes.set(id, { texture: load(canvas_), ...where });
            gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
        },
        forget(id) {
            gl.deleteTexture(pictures.get(id) || null);
            gl.deleteTexture(tapes.get(id)?.texture || null);
            tapes.delete(id);
            pictures.delete(id);
        },

        // sheets: with shown (0 blank, 1 developed) and white (left, top, right, bottom).
        draw(lines, { light, color }) {
            gl.clearColor(0, 0, 0, 0);
            gl.clear(gl.COLOR_BUFFER_BIT);
            gl.enable(gl.BLEND);
            gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
            const isFree = (sheet) => Boolean(sheet.falling);
            const isNear = (sheet) => isFree(sheet) || (
                sheet.x > -sheet.width - 60 && sheet.x < stage.width + sheet.width + 60 && sheet.y < stage.height + 40
            );
            const drawShadows = (sheets) => {
                const at = use(shadowProgram);
                gl.bindVertexArray(net);
                gl.uniform4f(at.uCast, 0.1, 0.36, WALL, 0);
                gl.uniform1f(at.uDark, 0.5);
                sheets.forEach((sheet) => {
                    place(at, sheet, turnOf(sheet));
                    // The further it is from the wall, the softer. Seen on its edge it hardly has one.
                    const far = isFree(sheet) ? Math.max(0, sheet.falling.paper.p[2]) : 0;
                    const flat = isFree(sheet) ? Math.abs(sheet.pose[8] + 0.36 * sheet.pose[7]) : 1;
                    gl.uniform1f(at.uDark, 0.5 * Math.min(1, 0.12 + 1.5 * flat) * (1 - 0.35 * Math.min(1, far / 180)));
                    gl.uniform1f(at.uSoft, (12 + 0.14 * far + 3 * Math.abs(Math.sin(sheet.pitch))) * (0.4 + 0.6 * sheet.unit));
                    drawNet();
                });
            };
            // On the sheet right behind it.
            const drawShadowOn = (sheet) => {
                const at = use(shadowProgram);
                gl.bindVertexArray(net);
                place(at, sheet, turnOf(sheet));
                gl.uniform4f(at.uCast, 1.5, 2.5, 0, 0);
                gl.uniform1f(at.uDark, 0.42);
                gl.uniform1f(at.uSoft, 3.5);
                drawNet();
            };
            const drawPinAt = (x, y, turn, big, flip) => {
                const at = use(pinProgram);
                gl.bindTexture(gl.TEXTURE_2D, pinPicture);
                gl.uniformMatrix3fv(at.uTurn, false, turn);
                gl.uniform3f(at.uAt, x, y, 0);
                gl.uniform4f(at.uPin, PIN.width * big, PIN.top * big, PIN.height * big, flip ? -1 : 1);
                drawNet();
            };
            const drawTape = (sheet) => {
                const tape = tapes.get(sheet.id);
                if (!tape) return;
                const at = use(tapeProgram);
                place(at, sheet, turnOf(sheet));
                gl.bindTexture(gl.TEXTURE_2D, tape.texture);
                gl.uniform4f(at.uTape, tape.left, tape.top, tape.width, tape.height);
                gl.uniform2f(at.uTilt, Math.cos(tape.tilt), Math.sin(tape.tilt));
                drawNet();
            };
            const drawEmptyPins = (line) => (line.bare || []).forEach((pin) => {
                const { x, y, lean = pin.lean } = line.pinAt(pin);
                const [c, s] = [Math.cos(lean), Math.sin(lean)];
                const turn = [c, -s, 0, s, c, 0, 0, 0, 1];
                const at = use(shadowProgram);
                gl.bindVertexArray(net);
                gl.uniformMatrix3fv(at.uTurn, false, turn);
                gl.uniform3f(at.uAt, x, y, 0);
                gl.uniform2f(at.uSize, 10 * line.pinSize, 48 * line.pinSize);
                gl.uniform2f(at.uClip, 0, -16 * line.pinSize);
                gl.uniform4f(at.uBend, 0, 0, 0, 0);
                gl.uniform4f(at.uBendMore, 0, 0, 0, 1);
                gl.uniform4f(at.uCast, 0.1, 0.36, WALL, 0);
                gl.uniform1f(at.uSoft, 5 * line.pinSize);
                gl.uniform1f(at.uDark, 0.42);
                drawNet();
                drawPinAt(x, y, turn, line.pinSize, pin.flip);
            });
            const drawSheet = (sheet, big, pinned = true) => {
                const others = behindOf(sheet);
                others.forEach((other, i) => {
                    drawSheet(other, big, false);
                    // What falls needs the depth only for itself. What hangs has a shadow on the one behind it.
                    if (isFree(sheet)) gl.clear(gl.DEPTH_BUFFER_BIT);
                    else drawShadowOn(others[i + 1] || sheet);
                });
                gl.bindVertexArray(net);
                let at = use(sheetProgram);
                place(at, sheet, turnOf(sheet));
                const picture = pictures.get(sheet.id);
                gl.bindTexture(gl.TEXTURE_2D, picture || pinPicture);
                gl.uniform4f(at.uWhite, ...sheet.white);
                gl.uniform4f(at.uLook, picture ? sheet.shown : 0, color, light, sheet.seed % 97);
                gl.uniform1f(at.uUnit, sheet.unit);
                drawNet();
                drawTape(sheet);
                if (isFree(sheet) || !pinned) return;

                // the clothespin, and its shadow on the paper
                const turn = turnOf({ ...sheet, askew: sheet.askew + sheet.pinLean, yaw: sheet.yaw * 0.6 });
                at = use(shadowProgram);
                gl.uniformMatrix3fv(at.uTurn, false, turn);
                gl.uniform3f(at.uAt, sheet.x, sheet.y, 0);
                gl.uniform2f(at.uSize, 11 * big, 27 * big);
                gl.uniform2f(at.uClip, 0, 7 * big);
                gl.uniform4f(at.uBend, 0, 0, 0, 0);
                gl.uniform4f(at.uBendMore, 0, 0, 0, 1);
                gl.uniform4f(at.uCast, 1.6 * big, 3.2 * big, 0, 0);
                gl.uniform1f(at.uSoft, 2.6 * big);
                gl.uniform1f(at.uDark, 0.4);
                drawNet();
                at = use(pinProgram);
                gl.bindTexture(gl.TEXTURE_2D, pinPicture);
                gl.uniformMatrix3fv(at.uTurn, false, turn);
                gl.uniform3f(at.uAt, sheet.x, sheet.y, 0);
                gl.uniform4f(at.uPin, PIN.width * big, PIN.top * big, PIN.height * big, sheet.pinFlip ? -1 : 1);
                drawNet();
            };
            lines.forEach((line) => {
                const hanging = line.sheets.filter((sheet) => !isFree(sheet) && !sheet.front && isNear(sheet));
                drawShadows(hanging.flatMap((sheet) => (sheet.behind ? [behindOf(sheet)[0], sheet] : [sheet])));
                if (line.loose) drawLoose(line.loose, line.thick, line.unit);
                else drawRope(line, line.thick);
                drawEmptyPins(line);
                hanging.forEach((sheet) => drawSheet(sheet, line.pinSize));
            });
            const holes = lines.flatMap((line) => line.sheets.filter((sheet) => !sheet.falling && !sheet.front && sheet.hole));
            holes.forEach(cut);
            // What falls is in front of everything, also of a second line.
            // Those further away first; a sheet that bends over itself needs the depth.
            const falling = lines.flatMap((line) => line.sheets.filter(isFree))
                .sort((a, b) => a.falling.paper.p[2] - b.falling.paper.p[2]);
            drawShadows(falling);
            gl.enable(gl.DEPTH_TEST);
            gl.depthFunc(gl.LEQUAL);
            falling.forEach((sheet) => {
                gl.clear(gl.DEPTH_BUFFER_BIT);
                drawSheet(sheet, 1);
            });
            gl.disable(gl.DEPTH_TEST);
            const front = inFront(lines);
            front.forEach(([sheet, big]) => {
                drawShadows([sheet]);
                drawSheet(sheet, big);
                cut(sheet);
            });
        },

        isLost: () => gl.isContextLost(),
        destroy() {
            gl.getExtension('WEBGL_lose_context')?.loseContext();
        },
    };
};
