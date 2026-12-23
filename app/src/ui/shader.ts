// Starts the graphics chip with one small program that colours every point of a rectangle.

const corners = 'attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}';

export type Painter = { gl: WebGLRenderingContext; at: (name: string) => WebGLUniformLocation | null };

/** Undefined when this device can't, so the caller can fall back to something plainer. */
export function startShader(colours: string, alpha: boolean): Painter | undefined {
  const canvas = document.createElement('canvas');
  const gl = canvas.getContext('webgl', { alpha, antialias: false, preserveDrawingBuffer: true });
  if (!gl) return undefined;
  const program = gl.createProgram()!;
  const parts = [
    [gl.VERTEX_SHADER, corners],
    [gl.FRAGMENT_SHADER, colours],
  ] as const;
  for (const [type, source] of parts) {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(shader));
      return undefined;
    }
    gl.attachShader(program, shader);
  }
  gl.bindAttribLocation(program, 0, 'a');
  gl.linkProgram(program);
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // One triangle, bigger than the screen.
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const known = new Map<string, WebGLUniformLocation | null>();
  const at = (name: string) => {
    if (!known.has(name)) known.set(name, gl.getUniformLocation(program, name));
    return known.get(name)!;
  };
  return { gl, at };
}
